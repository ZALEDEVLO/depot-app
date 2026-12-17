import { IdentiteDepotService } from './identite-depot.service';
import { HttpClient, HttpContext, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, of, switchMap, tap } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { UtilisateurConnecte } from './auth.models';
import { ECRITURE_COMPTE } from './compte-requete.context';

export interface ProfilCompte extends UtilisateurConnecte {
  readonly telephone: string;
  readonly adresse: string;
  readonly depot: { readonly nom_depot: string };
}
export interface ModificationProfil {
  readonly nom: string;
  readonly email: string;
  readonly telephone: string;
  readonly indicatif?: string;
  readonly adresse: string;
  readonly mot_de_passe_actuel?: string;
}
export interface ChangementMotDePasse {
  readonly mot_de_passe_actuel: string;
  readonly nouveau_mot_de_passe: string;
  readonly confirmation_mot_de_passe: string;
}
export interface ConfirmationMotDePasse {
  readonly detail: string;
  readonly reconnexion_requise: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProfilCompteService {
  private readonly http = inject(HttpClient);
  private readonly identiteDepot = inject(IdentiteDepotService);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/`;

  lire(): Observable<ProfilCompte> {
    return defer(() => {
      const version = this.auth.obtenirVersionSession();
      return this.http.get<ProfilCompte>(`${this.url}profil/`, {
        headers: this.entetes(), withCredentials: true,
      }).pipe(tap(profil => this.appliquer(profil, version)));
    });
  }

  modifier(donnees: ModificationProfil): Observable<ProfilCompte> {
    const corps: Record<string, string> = {
      nom: donnees.nom.trim(), email: donnees.email.trim(),
      telephone: donnees.telephone.trim(), adresse: donnees.adresse.trim(),
    };
    if (donnees.indicatif !== undefined) {
      corps['indicatif'] = donnees.indicatif;
    }
    if (donnees.mot_de_passe_actuel !== undefined) {
      corps['mot_de_passe_actuel'] = donnees.mot_de_passe_actuel;
    }
    return this.ecrireProfil('profil/', corps);
  }

  renommer(nom: string): Observable<ProfilCompte> {
    return this.ecrireProfil('depot/', { nom_depot: nom.trim() });
  }

  changerMotDePasse(donnees: ChangementMotDePasse): Observable<ConfirmationMotDePasse> {
    return defer(() => {
      const version = this.auth.obtenirVersionSession();
      return this.ecrire<ConfirmationMotDePasse>('POST', 'mot-de-passe/changer/', {
        mot_de_passe_actuel: donnees.mot_de_passe_actuel,
        nouveau_mot_de_passe: donnees.nouveau_mot_de_passe,
        confirmation_mot_de_passe: donnees.confirmation_mot_de_passe,
      }, version).pipe(tap(() => this.auth.fermerSessionLocale(version)));
    });
  }

  private ecrireProfil(chemin: string, corps: object): Observable<ProfilCompte> {
    return defer(() => {
      const version = this.auth.obtenirVersionSession();
      return this.ecrire<ProfilCompte>('PATCH', chemin, corps, version)
        .pipe(tap(profil => this.appliquer(profil, version)));
    });
  }

  private ecrire<T>(methode: string, chemin: string, corps: object, version: number): Observable<T> {
    const csrf$ = this.auth.utiliseSessionWeb()
      ? this.http.get<{ csrfToken: string }>(`${this.url}csrf/`, { withCredentials: true })
      : of({ csrfToken: '' });
    return csrf$.pipe(switchMap(({ csrfToken }) => {
      if (this.auth.obtenirVersionSession() !== version) {
        throw new Error('La session a changé pendant la requête.');
      }
      let headers = this.entetes();
      if (csrfToken) { headers = headers.set('X-CSRFToken', csrfToken); }
      return this.http.request<T>(methode, `${this.url}${chemin}`, {
        body: corps, headers, withCredentials: true,
        context: new HttpContext().set(ECRITURE_COMPTE, true),
      });
    }));
  }

  private entetes(): HttpHeaders {
    const access = this.auth.obtenirJetonAcces();
    if (!access) { throw new Error('Votre session est indisponible. Reconnectez-vous.'); }
    return new HttpHeaders({ Authorization: `Bearer ${access}` });
  }

  private appliquer(profil: ProfilCompte, version: number): void {
    this.auth.actualiserIdentite({
      id: profil.id, nom: profil.nom, email: profil.email, role: profil.role,
    }, version);
    this.identiteDepot.actualiser(profil.id, profil.depot.nom_depot, version);
  }
}

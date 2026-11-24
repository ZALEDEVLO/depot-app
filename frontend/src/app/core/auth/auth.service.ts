import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
} from '@angular/common/http';
import {
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';

import {
  Observable,
  catchError,
  defer,
  finalize,
  map,
  of,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  IdentifiantsConnexion,
  JetonsAuthentification,
  ReponseConnexion,
  ReponseDeconnexion,
  UtilisateurConnecte,
} from './auth.models';
import {
  SessionWebService,
  type ReponseSessionWeb,
} from './session-web.service';

type SessionActive =
  | {
  readonly type: 'mobile';
  readonly access: string;
  readonly refresh: string;
}
  | {
  readonly type: 'web';
  readonly access: string;
};

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly sessionWeb = inject(SessionWebService);

  private readonly urlMobile =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/mobile`;

  private readonly etatUtilisateur =
    signal<UtilisateurConnecte | null>(null);

  private readonly etatSession =
    signal<SessionActive | null>(null);

  private versionSession = 0;

  private renouvellementEnCours:
    Observable<JetonsAuthentification> | null = null;

  private restaurationWebEnCours:
    Observable<ReponseSessionWeb> | null = null;

  readonly utilisateur = this.etatUtilisateur.asReadonly();

  readonly estConnecte = computed(
    () =>
      this.etatUtilisateur() !== null &&
      this.etatSession() !== null,
  );

  utiliseSessionWeb(): boolean {
    return this.etatSession()?.type === 'web';
  }

  actualiserIdentite(utilisateur: UtilisateurConnecte, version: number): void {
    this.verifierVersion(version);
    if (this.etatUtilisateur()?.id !== utilisateur.id) {
      throw new Error('Le profil reçu ne correspond pas au compte connecté.');
    }
    this.etatUtilisateur.set(utilisateur);
  }

  fermerSessionLocale(version: number): void {
    this.verifierVersion(version);
    this.effacerEtatLocal();
  }

  obtenirJetonAcces(): string | null {
    return this.etatSession()?.access ?? null;
  }

  obtenirVersionSession(): number {
    return this.versionSession;
  }

  connecter(
    identifiants: IdentifiantsConnexion,
  ): Observable<ReponseConnexion> {
    return defer(() => {
      this.effacerEtatLocal();

      const version = this.versionSession;

      return this.http
        .post<ReponseConnexion>(
          `${this.urlMobile}/connexion/`,
          identifiants,
        )
        .pipe(
          tap((reponse) => {
            this.verifierVersion(version);

            this.etatSession.set({
              type: 'mobile',
              access: reponse.access,
              refresh: reponse.refresh,
            });

            this.etatUtilisateur.set(reponse.utilisateur);
          }),
        );
    });
  }

  connecterWeb(
    identifiants: IdentifiantsConnexion,
  ): Observable<ReponseSessionWeb> {
    return defer(() => {
      this.effacerEtatLocal();

      const version = this.versionSession;

      return this.sessionWeb.connecter(identifiants).pipe(
        tap((reponse) => {
          this.verifierVersion(version);
          this.appliquerSessionWeb(reponse);
        }),
      );
    });
  }

  restaurerSessionWeb(): Observable<ReponseSessionWeb> {
    return defer(() => {
      if (this.restaurationWebEnCours !== null) {
        return this.restaurationWebEnCours;
      }

      const version = this.versionSession;

      const restauration: Observable<ReponseSessionWeb> =
        this.sessionWeb.restaurer().pipe(
          tap((reponse) => {
            this.verifierVersion(version);
            this.appliquerSessionWeb(reponse);
          }),
          catchError((erreur: unknown) => {
            if (
              version === this.versionSession &&
              this.etatSession()?.type === 'web' &&
              this.estSessionWebAbsente(erreur)
            ) {
              this.effacerEtatLocal();
            }

            return throwError(() => erreur);
          }),
          finalize(() => {
            if (this.restaurationWebEnCours === restauration) {
              this.restaurationWebEnCours = null;
            }
          }),
          shareReplay({
            bufferSize: 1,
            refCount: false,
          }),
        );

      this.restaurationWebEnCours = restauration;

      return restauration;
    });
  }

  renouvelerAcces(): Observable<string> {
    return defer(() => {
      if (this.etatSession()?.type === 'web') {
        return this.restaurerSessionWeb().pipe(
          map((reponse) => reponse.access),
        );
      }

      return this.renouvelerJetons().pipe(
        map((jetons) => jetons.access),
      );
    });
  }

  chargerUtilisateur(): Observable<UtilisateurConnecte> {
    return defer(() => {
      const access = this.obtenirJetonAcces();
      const version = this.versionSession;

      if (access === null) {
        return throwError(
          () => new Error('Aucun jeton d’accès disponible.'),
        );
      }

      return this.http
        .get<UtilisateurConnecte>(
          `${this.urlMobile}/moi/`,
          {
            headers: this.creerEntetes(access),
          },
        )
        .pipe(
          tap((utilisateur) => {
            this.verifierVersion(version);
            this.etatUtilisateur.set(utilisateur);
          }),
        );
    });
  }

  renouvelerJetons(): Observable<JetonsAuthentification> {
    return defer(() => {
      if (this.renouvellementEnCours !== null) {
        return this.renouvellementEnCours;
      }

      const session = this.etatSession();
      const refresh =
        session?.type === 'mobile' ? session.refresh : null;

      if (!refresh) {
        return throwError(
          () => new Error(
            'Aucun jeton de renouvellement disponible.',
          ),
        );
      }

      const version = this.versionSession;

      const renouvellement: Observable<JetonsAuthentification> =
        this.http
          .post<JetonsAuthentification>(
            `${this.urlMobile}/renouvellement/`,
            { refresh },
          )
          .pipe(
            tap((jetons) => {
              this.verifierVersion(version);

              this.etatSession.set({
                type: 'mobile',
                access: jetons.access,
                refresh: jetons.refresh,
              });
            }),
            catchError((erreur: unknown) => {
              if (
                version === this.versionSession &&
                erreur instanceof HttpErrorResponse &&
                (erreur.status === 401 || erreur.status === 403)
              ) {
                this.effacerEtatLocal();
              }

              return throwError(() => erreur);
            }),
            finalize(() => {
              if (this.renouvellementEnCours === renouvellement) {
                this.renouvellementEnCours = null;
              }
            }),
            shareReplay({
              bufferSize: 1,
              refCount: false,
            }),
          );

      this.renouvellementEnCours = renouvellement;

      return renouvellement;
    });
  }

  deconnecter(): Observable<ReponseDeconnexion> {
    return defer(() => {
      const session = this.etatSession();

      this.effacerEtatLocal();

      if (session === null) {
        return of({
          detail: 'Aucune connexion locale active.',
        });
      }

      if (session.type === 'web') {
        return this.sessionWeb.deconnecter().pipe(
          map(() => ({
            detail: 'Déconnexion web réussie.',
          })),
        );
      }

      return this.http.post<ReponseDeconnexion>(
        `${this.urlMobile}/deconnexion/`,
        { refresh: session.refresh },
        { headers: this.creerEntetes(session.access) },
      );
    });
  }

  private appliquerSessionWeb(reponse: ReponseSessionWeb): void {
    this.etatSession.set({
      type: 'web',
      access: reponse.access,
    });

    this.etatUtilisateur.set(reponse.utilisateur);
  }

  private estSessionWebAbsente(erreur: unknown): boolean {
    if (!(erreur instanceof HttpErrorResponse) || erreur.status !== 401) {
      return false;
    }

    const corps: unknown = erreur.error;

    return (
      typeof corps === 'object' &&
      corps !== null &&
      'code' in corps &&
      corps.code === 'session_absente_ou_invalide'
    );
  }

  private creerEntetes(access: string): HttpHeaders {
    return new HttpHeaders({
      Authorization: `Bearer ${access}`,
    });
  }

  private verifierVersion(version: number): void {
    if (version !== this.versionSession) {
      throw new Error(
        'La session a changé pendant la requête.',
      );
    }
  }

  private effacerEtatLocal(): void {
    this.versionSession += 1;
    this.etatSession.set(null);
    this.etatUtilisateur.set(null);
    this.renouvellementEnCours = null;
    this.restaurationWebEnCours = null;
  }
}

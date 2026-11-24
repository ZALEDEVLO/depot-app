import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, tap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api.config';

export interface CommandeATraiter {
  readonly id: string;
  readonly numero_commande: string;
  readonly nom_client: string;
  readonly date_commande: string;
  readonly total: string;
}
export interface TableauBordVendeur {
  readonly nombre_clients: number;
  readonly nombre_categories: number;
  readonly nombre_produits: number;
  readonly nombre_commandes_en_attente: number;
  readonly nombre_commandes_traitees: number;
  readonly commandes_a_traiter: readonly CommandeATraiter[];
}

@Injectable({ providedIn: 'root' })
export class TableauBordVendeurService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/tableau-de-bord/`;

  lire(): Observable<TableauBordVendeur> {
    return defer(() => {
      const version = this.auth.obtenirVersionSession();
      const access = this.auth.obtenirJetonAcces();
      if (!access || this.auth.utilisateur()?.role !== 'VENDEUR') {
        return throwError(() => new Error('Accès réservé au vendeur connecté.'));
      }
      return this.http.get<TableauBordVendeur>(this.url, {
        headers: new HttpHeaders({ Authorization: `Bearer ${access}` }),
        withCredentials: true,
      }).pipe(tap(() => {
        if (this.auth.obtenirVersionSession() !== version) {
          throw new Error('La session a changé pendant le chargement.');
        }
      }));
    });
  }
}

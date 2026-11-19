import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';
import {
  Injectable,
  inject,
} from '@angular/core';

import { Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  AnnulationCommande,
  Commande,
  CreationCommande,
  PageCommandes,
  PaginationCommandes,
} from './commandes.models';

@Injectable({
  providedIn: 'root',
})
export class CommandesService {
  private readonly http = inject(HttpClient);

  private readonly urlCommandes =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/commandes`;

  lister(
    pagination: PaginationCommandes = {},
  ): Observable<PageCommandes> {
    let params = new HttpParams();

    if (pagination.page !== undefined) {
      params = params.set(
        'page',
        pagination.page,
      );
    }

    if (pagination.page_size !== undefined) {
      params = params.set(
        'page_size',
        pagination.page_size,
      );
    }

    return this.http.get<PageCommandes>(
      `${this.urlCommandes}/`,
      { params },
    );
  }

  obtenir(
    commandeId: string,
  ): Observable<Commande> {
    return this.http.get<Commande>(
      this.urlDetail(commandeId),
    );
  }

  creerDepuisPanier(
    donnees: CreationCommande,
  ): Observable<Commande> {
    return this.http.post<Commande>(
      `${this.urlCommandes}/`,
      {
        nom_destinataire: donnees.nom_destinataire,
        telephone_contact: donnees.telephone_contact,
        commentaire_client:
          donnees.commentaire_client ?? '',
      },
    );
  }

  annuler(
    commandeId: string,
    donnees: AnnulationCommande = {},
  ): Observable<Commande> {
    return this.http.post<Commande>(
      `${this.urlDetail(commandeId)}annuler/`,
      {
        motif: donnees.motif ?? '',
      },
    );
  }

  private urlDetail(commandeId: string): string {
    return (
      `${this.urlCommandes}/` +
      `${encodeURIComponent(commandeId)}/`
    );
  }
}

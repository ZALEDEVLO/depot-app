import { HttpClient } from '@angular/common/http';
import {
  Injectable,
  inject,
} from '@angular/core';

import { Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  Paiement,
  StatutPaiementCommande,
} from './paiements.models';

@Injectable({
  providedIn: 'root',
})
export class PaiementsService {
  private readonly http = inject(HttpClient);

  private readonly urlPaiements =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/paiements/commandes`;

  payer(commandeId: string): Observable<Paiement> {
    return this.http.post<Paiement>(
      `${this.urlCommande(commandeId)}payer/`,
      {},
    );
  }

  statut(commandeId: string): Observable<StatutPaiementCommande> {
    return this.http.get<StatutPaiementCommande>(
      `${this.urlCommande(commandeId)}statut/`,
    );
  }

  private urlCommande(commandeId: string): string {
    return (
      `${this.urlPaiements}/` +
      `${encodeURIComponent(commandeId)}/`
    );
  }
}

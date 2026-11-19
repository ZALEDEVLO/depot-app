import { HttpClient } from '@angular/common/http';
import {
  Injectable,
  inject,
} from '@angular/core';

import { Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  AjoutProduitPanier,
  ModificationQuantitePanier,
  Panier,
} from './panier.models';

@Injectable({
  providedIn: 'root',
})
export class PanierService {
  private readonly http = inject(HttpClient);

  private readonly urlPanier =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/panier`;

  consulter(): Observable<Panier> {
    return this.http.get<Panier>(
      `${this.urlPanier}/`,
    );
  }

  ajouterProduit(
    donnees: AjoutProduitPanier,
  ): Observable<Panier> {
    return this.http.post<Panier>(
      `${this.urlPanier}/lignes/`,
      {
        produit_id: donnees.produit_id,
        quantite: donnees.quantite,
      },
    );
  }

  modifierQuantite(
    ligneId: string,
    donnees: ModificationQuantitePanier,
  ): Observable<Panier> {
    return this.http.patch<Panier>(
      this.urlLigne(ligneId),
      {
        quantite: donnees.quantite,
      },
    );
  }

  retirerLigne(
    ligneId: string,
  ): Observable<Panier> {
    return this.http.delete<Panier>(
      this.urlLigne(ligneId),
    );
  }

  vider(): Observable<Panier> {
    return this.http.delete<Panier>(
      `${this.urlPanier}/`,
    );
  }

  private urlLigne(ligneId: string): string {
    return (
      `${this.urlPanier}/lignes/` +
      `${encodeURIComponent(ligneId)}/`
    );
  }
}

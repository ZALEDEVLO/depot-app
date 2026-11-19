import { HttpClient } from '@angular/common/http';
import {
  Injectable,
  inject,
} from '@angular/core';

import { Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ProduitVendeur } from './catalogue-vendeur.models';

export interface CreationProduitVendeur {
  readonly categorie_id: string;
  readonly reference: string;
  readonly nom: string;
  readonly description: string;
  readonly prix: string;
  readonly unite_vente: string;
  readonly quantite_minimale: string;
  readonly pas_quantite: string;
  readonly seuil_alerte_stock: string;
  readonly stock_initial: string;
}

export type ModificationProduitVendeur = Partial<
  Omit<CreationProduitVendeur, 'stock_initial'>
>;

@Injectable({
  providedIn: 'root',
})
export class ProduitsVendeurEcritureService {
  private readonly http = inject(HttpClient);

  private readonly urlProduits =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue/produits/`;

  creer(
    donnees: CreationProduitVendeur,
  ): Observable<ProduitVendeur> {
    return this.http.post<ProduitVendeur>(
      this.urlProduits,
      {
        categorie_id: donnees.categorie_id,
        reference: donnees.reference.trim(),
        nom: donnees.nom.trim(),
        description: donnees.description.trim(),
        prix: donnees.prix,
        unite_vente: donnees.unite_vente.trim(),
        quantite_minimale: donnees.quantite_minimale,
        pas_quantite: donnees.pas_quantite,
        seuil_alerte_stock: donnees.seuil_alerte_stock,
        stock_initial: donnees.stock_initial,
      },
    );
  }

  modifier(
    id: string,
    donnees: ModificationProduitVendeur,
  ): Observable<ProduitVendeur> {
    const champsAutorises: readonly (
      keyof ModificationProduitVendeur
      )[] = [
      'categorie_id',
      'reference',
      'nom',
      'description',
      'prix',
      'unite_vente',
      'quantite_minimale',
      'pas_quantite',
      'seuil_alerte_stock',
    ];

    const corps: Record<string, string> = {};

    for (const champ of champsAutorises) {
      const valeur = donnees[champ];

      if (valeur !== undefined) {
        corps[champ] = valeur.trim();
      }
    }

    return this.http.patch<ProduitVendeur>(
      `${this.urlProduits}${encodeURIComponent(id)}/`,
      corps,
    );
  }
}

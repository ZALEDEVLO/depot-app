import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ProduitVendeur } from './catalogue-vendeur.models';

export type ActionPublicationProduit = 'publier' | 'masquer' | 'archiver';
const ACTIONS: readonly string[] = ['publier', 'masquer', 'archiver'];

@Injectable({ providedIn: 'root' })
export class PublicationProduitVendeurService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue/produits/`;

  executer(produitId: string, action: ActionPublicationProduit): Observable<ProduitVendeur> {
    if (!ACTIONS.includes(action)) {
      return throwError(() => new Error('Action produit non autorisée.'));
    }
    return this.http.post<ProduitVendeur>(
      `${this.base}${encodeURIComponent(produitId)}/${action}/`, {},
    );
  }
}

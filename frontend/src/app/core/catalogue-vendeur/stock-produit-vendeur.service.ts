import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ProduitVendeur } from './catalogue-vendeur.models';

@Injectable({ providedIn: 'root' })
export class StockProduitVendeurService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue/produits/`;

  ajuster(produitId: string, variation: string): Observable<ProduitVendeur> {
    return this.http.post<ProduitVendeur>(
      `${this.base}${encodeURIComponent(produitId)}/stock/`,
      { variation: variation.trim() },
    );
  }
}

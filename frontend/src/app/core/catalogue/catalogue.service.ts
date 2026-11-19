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
  Categorie,
  FiltresProduits,
  PageCatalogue,
  ParametresPaginationCatalogue,
  Produit,
} from './catalogue.models';

@Injectable({
  providedIn: 'root',
})
export class CatalogueService {
  private readonly http = inject(HttpClient);

  private readonly urlCatalogue =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/catalogue`;

  listerCategories(
    pagination: ParametresPaginationCatalogue = {},
  ): Observable<PageCatalogue<Categorie>> {
    return this.http.get<PageCatalogue<Categorie>>(
      `${this.urlCatalogue}/categories/`,
      {
        params: this.creerPagination(pagination),
      },
    );
  }

  listerProduits(
    filtres: FiltresProduits = {},
  ): Observable<PageCatalogue<Produit>> {
    let params = this.creerPagination(filtres);

    const recherche = filtres.search?.trim();
    const categorie = filtres.categorie?.trim();

    if (recherche) {
      params = params.set(
        'search',
        recherche,
      );
    }

    if (categorie) {
      params = params.set(
        'categorie',
        categorie,
      );
    }

    return this.http.get<PageCatalogue<Produit>>(
      `${this.urlCatalogue}/produits/`,
      { params },
    );
  }

  obtenirProduit(
    produitId: string,
  ): Observable<Produit> {
    return this.http.get<Produit>(
      `${this.urlCatalogue}/produits/` +
      `${encodeURIComponent(produitId)}/`,
    );
  }

  private creerPagination(
    pagination: ParametresPaginationCatalogue,
  ): HttpParams {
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

    return params;
  }
}

import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';
import {
  Injectable,
  inject,
} from '@angular/core';

import {
  EMPTY,
  Observable,
  expand,
  reduce,
} from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  CategorieVendeur,
  FiltresProduitsVendeur,
  PageCategoriesVendeur,
  PageProduitsVendeur,
  ProduitVendeur,
} from './catalogue-vendeur.models';

@Injectable({
  providedIn: 'root',
})
export class CatalogueVendeurService {
  private readonly http = inject(HttpClient);

  private readonly urlCatalogue =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue`;

  listerProduits(
    filtres: FiltresProduitsVendeur = {},
  ): Observable<PageProduitsVendeur> {
    let params = new HttpParams();

    const recherche = filtres.search?.trim();
    const categorie = filtres.categorie?.trim();

    if (recherche) {
      params = params.set('search', recherche);
    }

    if (categorie) {
      params = params.set('categorie', categorie);
    }

    if (filtres.inclure_archives !== undefined) {
      params = params.set(
        'inclure_archives',
        String(filtres.inclure_archives),
      );
    }

    if (filtres.page !== undefined) {
      params = params.set('page', filtres.page);
    }

    if (filtres.page_size !== undefined) {
      params = params.set('page_size', filtres.page_size);
    }

    return this.http.get<PageProduitsVendeur>(
      `${this.urlCatalogue}/produits/`,
      { params },
    );
  }

  obtenirProduit(id: string): Observable<ProduitVendeur> {
    return this.http.get<ProduitVendeur>(
      `${this.urlCatalogue}/produits/${encodeURIComponent(id)}/`,
    );
  }

  toutesCategories(): Observable<readonly CategorieVendeur[]> {
    return this.pageCategories(1).pipe(
      expand((page, index) =>
        page.next
          ? this.pageCategories(index + 2)
          : EMPTY,
      ),
      reduce(
        (
          categories: readonly CategorieVendeur[],
          page: PageCategoriesVendeur,
        ) => [...categories, ...page.results],
        [] as readonly CategorieVendeur[],
      ),
    );
  }

  private pageCategories(
    numero: number,
  ): Observable<PageCategoriesVendeur> {
    return this.http.get<PageCategoriesVendeur>(
      `${this.urlCatalogue}/categories/`,
      {
        params: new HttpParams()
          .set('page', numero)
          .set('page_size', 100),
      },
    );
  }
}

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
  CategorieVendeur,
  PageCategoriesVendeur,
} from '../catalogue-vendeur/catalogue-vendeur.models';

export interface EcritureCategorieVendeur {
  readonly nom: string;
  readonly description: string;
  readonly ordre_affichage: number;
}

@Injectable({
  providedIn: 'root',
})
export class CategoriesVendeurService {
  private readonly http = inject(HttpClient);

  private readonly urlCategories =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue/categories`;

  lister(
    page = 1,
  ): Observable<PageCategoriesVendeur> {
    return this.http.get<PageCategoriesVendeur>(
      `${this.urlCategories}/`,
      {
        params: new HttpParams()
          .set('page', page)
          .set('page_size', 10),
      },
    );
  }

  creer(
    donnees: EcritureCategorieVendeur,
  ): Observable<CategorieVendeur> {
    return this.http.post<CategorieVendeur>(
      `${this.urlCategories}/`,
      this.corpsEcriture(donnees),
    );
  }

  modifier(
    id: string,
    donnees: EcritureCategorieVendeur,
  ): Observable<CategorieVendeur> {
    return this.http.patch<CategorieVendeur>(
      `${this.urlCategories}/${encodeURIComponent(id)}/`,
      this.corpsEcriture(donnees),
    );
  }

  activer(id: string): Observable<CategorieVendeur> {
    return this.http.post<CategorieVendeur>(
      `${this.urlCategories}/${encodeURIComponent(id)}/activer/`,
      {},
    );
  }

  desactiver(id: string): Observable<CategorieVendeur> {
    return this.http.post<CategorieVendeur>(
      `${this.urlCategories}/${encodeURIComponent(id)}/desactiver/`,
      {},
    );
  }

  private corpsEcriture(
    donnees: EcritureCategorieVendeur,
  ): EcritureCategorieVendeur {
    return {
      nom: donnees.nom.trim(),
      description: donnees.description.trim(),
      ordre_affichage: donnees.ordre_affichage,
    };
  }
}

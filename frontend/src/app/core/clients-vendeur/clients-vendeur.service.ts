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
  ClientVendeur,
  FiltresClientsVendeur,
  PageClientsVendeur,
} from './clients-vendeur.models';

@Injectable({
  providedIn: 'root',
})
export class ClientsVendeurService {
  private readonly http = inject(HttpClient);

  private readonly urlClients =
    `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/clients`;

  lister(
    filtres: FiltresClientsVendeur = {},
  ): Observable<PageClientsVendeur> {
    let params = new HttpParams();

    const recherche = filtres.search?.trim();

    if (recherche) {
      params = params.set('search', recherche);
    }

    if (filtres.page !== undefined) {
      params = params.set('page', filtres.page);
    }

    if (filtres.page_size !== undefined) {
      params = params.set('page_size', filtres.page_size);
    }

    return this.http.get<PageClientsVendeur>(
      `${this.urlClients}/`,
      { params },
    );
  }

  obtenir(id: string): Observable<ClientVendeur> {
    return this.http.get<ClientVendeur>(
      `${this.urlClients}/${encodeURIComponent(id)}/`,
    );
  }
}

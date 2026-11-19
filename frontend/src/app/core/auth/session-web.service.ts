import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, switchMap } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import type {
  IdentifiantsConnexion,
  UtilisateurConnecte,
} from './auth.models';

export interface ReponseSessionWeb {
  readonly access: string;
  readonly utilisateur: UtilisateurConnecte;
  readonly csrf: string;
}

@Injectable({ providedIn: 'root' })
export class SessionWebService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/session-web/`;

  connecter(identifiants: IdentifiantsConnexion): Observable<ReponseSessionWeb> {
    return this.poster<ReponseSessionWeb>(this.url, {
      email: identifiants.email,
      mot_de_passe: identifiants.mot_de_passe,
    });
  }

  restaurer(): Observable<ReponseSessionWeb> {
    return this.poster<ReponseSessionWeb>(`${this.url}restaurer/`, {});
  }

  deconnecter(): Observable<void> {
    return this.poster<void>(`${this.url}deconnexion/`, {});
  }

  private poster<T>(url: string, corps: object): Observable<T> {
    return this.http.get<{ csrf: string }>(this.url).pipe(
      switchMap(({ csrf }) =>
        this.http.post<T>(url, corps, {
          headers: { 'X-CSRFToken': csrf },
        }),
      ),
    );
  }
}

import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';

export interface VersionDesktop {
  disponible: boolean;
  version?: string;
  taille_octets?: number;
  sha256?: string;
  plateforme?: 'windows';
  architecture?: 'x64';
  signature_verifiee?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ApplicationDesktopService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/application-desktop/`;

  consulter(): Observable<VersionDesktop> {
    return this.http.get<VersionDesktop>(this.url, this.options());
  }

  telecharger(): Observable<Blob> {
    return this.http.get(`${this.url}telecharger/`, { ...this.options(), responseType: 'blob' });
  }

  private options() {
    const jeton = this.auth.obtenirJetonAcces();
    return {
      withCredentials: true,
      headers: new HttpHeaders(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
    };
  }
}

import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
export interface VersionAndroid { disponible: boolean; version?: string; taille_octets?: number; sha256?: string; }
@Injectable({ providedIn: 'root' })
export class ApplicationAndroidService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/application-android/`;
  consulter(): Observable<VersionAndroid> { return this.http.get<VersionAndroid>(this.url, this.options()); }
  telecharger(): Observable<Blob> { return this.http.get(`${this.url}telecharger/`, { ...this.options(), responseType: 'blob' }); }
  lienTelechargement(): Observable<{ url: string; expire_dans: number }> { return this.http.get<{ url: string; expire_dans: number }>(`${this.url}telecharger-lien/`, this.options()); }
  private options() { const jeton = this.auth.obtenirJetonAcces(); return { withCredentials: true, headers: new HttpHeaders(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }; }
}

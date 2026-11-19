import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import {
  CommandeVendeur, FiltresCommandesVendeur, PageCommandesVendeur,
} from './commandes-vendeur.models';

@Injectable({ providedIn: 'root' })
export class CommandesVendeurService {
  private readonly http = inject(HttpClient);
  private readonly urlCommandes = `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/commandes`;

  lister(filtres: FiltresCommandesVendeur = {}): Observable<PageCommandesVendeur> {
    let params = new HttpParams();
    if (filtres.page !== undefined) params = params.set('page', filtres.page);
    if (filtres.page_size !== undefined) params = params.set('page_size', filtres.page_size);
    if (filtres.statut !== undefined) params = params.set('statut', filtres.statut);
    return this.http.get<PageCommandesVendeur>(`${this.urlCommandes}/`, { params });
  }

  obtenir(commandeId: string): Observable<CommandeVendeur> {
    return this.http.get<CommandeVendeur>(this.urlDetail(commandeId));
  }
  confirmer(commandeId: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}confirmer/`, {});
  }
  refuser(commandeId: string, motif: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}refuser/`, { motif });
  }
  annuler(commandeId: string, motif: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}annuler/`, { motif });
  }
  commencerPreparation(commandeId: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}preparer/`, {});
  }
  marquerPrete(commandeId: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}prete/`, {});
  }
  terminerRetrait(commandeId: string): Observable<CommandeVendeur> {
    return this.http.post<CommandeVendeur>(`${this.urlDetail(commandeId)}terminer/`, {});
  }
  private urlDetail(commandeId: string): string {
    return `${this.urlCommandes}/${encodeURIComponent(commandeId)}/`;
  }
}

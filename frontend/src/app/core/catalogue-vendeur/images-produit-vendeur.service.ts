import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ImageProduit } from '../catalogue/catalogue.models';

@Injectable({ providedIn: 'root' })
export class ImagesProduitVendeurService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL).replace(/\/+$/, '')}/vendeur/catalogue/produits/`;

  private url(produitId: string): string {
    return `${this.base}${encodeURIComponent(produitId)}/images/`;
  }

  ajouter(produitId: string, fichier: File, texteAlternatif = ''): Observable<ImageProduit> {
    const donnees = new FormData();
    donnees.append('image', fichier, fichier.name);
    donnees.append('texte_alternatif', texteAlternatif.trim());
    return this.http.post<ImageProduit>(this.url(produitId), donnees);
  }

  definirPrincipale(produitId: string, imageId: string): Observable<ImageProduit> {
    return this.http.post<ImageProduit>(
      `${this.url(produitId)}${encodeURIComponent(imageId)}/principale/`, {},
    );
  }

  supprimer(produitId: string, imageId: string): Observable<void> {
    return this.http.delete<void>(`${this.url(produitId)}${encodeURIComponent(imageId)}/`);
  }
}

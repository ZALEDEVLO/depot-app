import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';

export function lignesEntreprise(nom: string): readonly [string, string] {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length < 2) { return [mots[0] ?? '', '']; }
  let coupure = 1;
  let ecart = Infinity;
  for (let i = 1; i < mots.length; i += 1) {
    const difference = Math.abs(mots.slice(0, i).join(' ').length - mots.slice(i).join(' ').length);
    if (difference < ecart) { ecart = difference; coupure = i; }
  }
  return [mots.slice(0, coupure).join(' '), mots.slice(coupure).join(' ')];
}

@Injectable({ providedIn: 'root' })
export class IdentiteDepotService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/profil/`;
  private readonly etat = signal<{ id: string; version: number; nom: string } | null>(null);
  private revision = 0;
  private enCours: string | null = null;
  readonly erreur = signal(false);
  readonly chargement = signal(false);
  readonly nom = computed(() => {
    const compte = this.auth.utilisateur();
    const etat = this.etat();
    if (!compte || compte.role !== 'VENDEUR' || !etat || etat.id !== compte.id || etat.version !== this.auth.obtenirVersionSession()) { return ''; }
    return etat.nom;
  });
  readonly lignes = computed(() => lignesEntreprise(this.nom()));

  actualiser(id: string, nom: string, version: number): void {
    if (this.auth.utilisateur()?.id !== id || this.auth.obtenirVersionSession() !== version) { return; }
    this.revision += 1;
    this.etat.set({ id, nom: nom.trim(), version });
    this.erreur.set(false);
  }

  charger(): void {
    const compte = this.auth.utilisateur();
    if (!compte || compte.role !== 'VENDEUR') { return; }
    const version = this.auth.obtenirVersionSession();
    const cle = `${compte.id}:${version}`;
    const etat = this.etat();
    if (this.enCours === cle || (etat?.id === compte.id && etat.version === version)) { return; }
    const access = this.auth.obtenirJetonAcces();
    if (!access) { return; }
    const revision = this.revision;
    this.enCours = cle; this.chargement.set(true); this.erreur.set(false);
    this.http.get<{ id: string; role: string; depot: { nom_depot: string } }>(this.url, {
      headers: new HttpHeaders({ Authorization: `Bearer ${access}` }), withCredentials: true,
    }).pipe(finalize(() => {
      if (this.enCours === cle) { this.enCours = null; this.chargement.set(false); }
    })).subscribe({
      next: profil => {
        if (revision === this.revision && profil.id === compte.id && profil.role === 'VENDEUR') {
          this.actualiser(profil.id, profil.depot.nom_depot, version);
        }
      },
      error: () => {
        if (this.auth.utilisateur()?.id === compte.id && this.auth.obtenirVersionSession() === version && revision === this.revision) { this.erreur.set(true); }
      },
    });
  }
}

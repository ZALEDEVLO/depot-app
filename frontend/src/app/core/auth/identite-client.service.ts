import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize, timeout } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { lignesEntreprise } from './identite-depot.service';

export interface InformationsDepotClient {
  readonly nom_depot: string;
  readonly telephone: string;
  readonly adresse: string;
}
interface ReponseIdentiteClient {
  readonly id: string;
  readonly role: string;
  readonly depot: InformationsDepotClient;
}

@Injectable({ providedIn: 'root' })
export class IdentiteClientService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes/identite-depot/`;
  private readonly etat = signal<{ cle: string; depot: InformationsDepotClient } | null>(null);
  private readonly enCours = signal<string | null>(null);
  private readonly echec = signal<string | null>(null);
  readonly donnees = computed(() => {
    const cle = this.cleCourante();
    const etat = this.etat();
    return cle && etat?.cle === cle ? etat.depot : null;
  });
  readonly nom = computed(() => this.donnees()?.nom_depot.trim() ?? '');
  readonly lignes = computed(() => lignesEntreprise(this.nom()));
  readonly chargement = computed(() => Boolean(this.cleCourante()) && this.enCours() === this.cleCourante());
  readonly erreur = computed(() => Boolean(this.cleCourante()) && this.echec() === this.cleCourante());

  charger(actualiser = false): void {
    const cle = this.cleCourante();
    const compte = this.auth.utilisateur();
    if (!cle || !compte) { return; }
    const access = this.auth.obtenirJetonAcces();
    if (!access || this.enCours() === cle || (!actualiser && this.etat()?.cle === cle)) { return; }
    this.enCours.set(cle); this.echec.set(null);
    this.http.get<ReponseIdentiteClient>(this.url, {
      headers: new HttpHeaders({ Authorization: `Bearer ${access}` }), withCredentials: true,
    }).pipe(timeout(10000), finalize(() => {
      if (this.enCours() === cle) { this.enCours.set(null); }
    })).subscribe({
      next: reponse => {
        if (this.cleCourante() !== cle) { return; }
        if (reponse.id !== compte.id || reponse.role !== 'CLIENT'
          || typeof reponse.depot?.nom_depot !== 'string'
          || typeof reponse.depot?.telephone !== 'string'
          || typeof reponse.depot?.adresse !== 'string') {
          this.etat.set(null); this.echec.set(cle); return;
        }
        this.etat.set({ cle, depot: reponse.depot });
      },
      error: () => {
        if (this.cleCourante() === cle) { this.etat.set(null); this.echec.set(cle); }
      },
    });
  }

  private cleCourante(): string | null {
    const compte = this.auth.utilisateur();
    return compte?.role === 'CLIENT' ? `${compte.id}:${this.auth.obtenirVersionSession()}` : null;
  }
}

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';

export interface ProduitPromotion {
  readonly id: string;
  readonly prix: string;
  readonly promo_pourcentage?: string | null;
  readonly promo_debut?: string | null;
  readonly promo_fin?: string | null;
  readonly promo_active?: boolean;
  readonly prix_promo?: string | null;
}

@Component({
  selector: 'app-promotion-produit-vendeur',
  imports: [ReactiveFormsModule],
  templateUrl: './promotion-produit-vendeur.html',
  styleUrl: './promotion-produit-vendeur.scss',
})
export class PromotionProduitVendeur {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly base = inject(API_BASE_URL).replace(/\/$/, '');

  readonly produit = input.required<ProduitPromotion>();
  readonly actualise = output<void>();

  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');

  readonly formulaire = new FormGroup({
    pourcentage: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{1,2}([.,]\d{1,2})?$/)],
    }),
    debut: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    fin: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    effect(() => {
      const p = this.produit();
      this.formulaire.reset({
        pourcentage: p.promo_pourcentage ? String(Number(p.promo_pourcentage)) : '',
        debut: this.versLocal(p.promo_debut),
        fin: this.versLocal(p.promo_fin),
      });
    });
  }

  apercu(): number | null {
    const pourcentage = Number(this.formulaire.controls.pourcentage.value.replace(',', '.'));
    const prix = Number(this.produit().prix);
    if (!Number.isFinite(pourcentage) || pourcentage <= 0 || pourcentage > 90 || !Number.isFinite(prix)) {
      return null;
    }
    return Math.round(prix - (prix * pourcentage) / 100);
  }

  enregistrer(): void {
    if (this.envoi()) {
      return;
    }
    this.erreur.set('');
    this.information.set('');
    this.formulaire.markAllAsTouched();
    if (this.formulaire.invalid) {
      this.erreur.set('Vérifiez le pourcentage (0,01 à 90) et les deux dates.');
      return;
    }
    const valeurs = this.formulaire.getRawValue();
    const debut = new Date(valeurs.debut);
    const fin = new Date(valeurs.fin);
    if (Number.isNaN(debut.getTime()) || Number.isNaN(fin.getTime()) || fin <= debut) {
      this.erreur.set('La fin doit être après le début.');
      return;
    }
    this.envoi.set(true);
    this.http
      .post(this.url(), {
        pourcentage: valeurs.pourcentage.replace(',', '.'),
        debut: debut.toISOString(),
        fin: fin.toISOString(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.envoi.set(false)))
      .subscribe({
        next: () => {
          this.information.set('Promotion enregistrée.');
          this.actualise.emit();
        },
        error: (e: unknown) => this.erreur.set(this.message(e)),
      });
  }

  retirer(): void {
    if (this.envoi()) {
      return;
    }
    this.erreur.set('');
    this.information.set('');
    this.envoi.set(true);
    this.http
      .delete(this.url())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.envoi.set(false)))
      .subscribe({
        next: () => {
          this.information.set('Promotion retirée.');
          this.actualise.emit();
        },
        error: (e: unknown) => this.erreur.set(this.message(e)),
      });
  }

  private url(): string {
    return `${this.base}/vendeur/catalogue/produits/${this.produit().id}/promotion/`;
  }

  private versLocal(iso?: string | null): string {
    if (!iso) {
      return '';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return '';
    }
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  private message(e: unknown): string {
    if (e instanceof HttpErrorResponse && e.status === 400 && typeof e.error === 'object' && e.error) {
      const textes: string[] = [];
      for (const valeur of Object.values(e.error as Record<string, unknown>)) {
        if (Array.isArray(valeur)) {
          textes.push(...valeur.filter((x): x is string => typeof x === 'string'));
        } else if (typeof valeur === 'string') {
          textes.push(valeur);
        }
      }
      if (textes.length) {
        return textes.join(' ');
      }
    }
    if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) {
      return 'Accès refusé. Reconnectez-vous.';
    }
    return "L'opération n'a pas pu être confirmée. Rechargez la fiche avant de réessayer.";
  }
}

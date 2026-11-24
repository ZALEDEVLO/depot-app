import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { TableauBordVendeur, TableauBordVendeurService } from '../../../core/tableau-bord-vendeur/tableau-bord-vendeur.service';

@Component({
  selector: 'app-tableau-bord-vendeur',
  imports: [DatePipe, RouterLink],
  templateUrl: './tableau-bord-vendeur.html',
  styleUrl: './tableau-bord-vendeur.scss',
})
export class TableauBordVendeurPage {
  private readonly api = inject(TableauBordVendeurService);
  private readonly destroyRef = inject(DestroyRef);
  readonly donnees = signal<TableauBordVendeur | null>(null);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  constructor() { this.charger(); }

  charger(): void {
    if (this.chargement()) { return; }
    this.chargement.set(true); this.erreur.set(''); this.donnees.set(null);
    this.api.lire().pipe(
      timeout(15000), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.chargement.set(false)),
    ).subscribe({
      next: donnees => this.donnees.set(donnees),
      error: (erreur: unknown) => {
        this.erreur.set(erreur instanceof HttpErrorResponse && [401, 403].includes(erreur.status)
          ? 'Accès refusé. Vérifiez votre connexion avec le compte vendeur actif du dépôt.'
          : 'Impossible de charger le tableau de bord. Réessayez.');
      },
    });
  }

  montant(valeur: string): string {
    const nombre = Number(valeur);
    return Number.isFinite(nombre) && valeur.trim() !== ''
      ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(nombre) + ' FCFA'
      : '—';
  }
}

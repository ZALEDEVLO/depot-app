import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  messageErreurClientsVendeur,
} from '../../../core/clients-vendeur/clients-vendeur.erreurs';
import {
  PageClientsVendeur,
} from '../../../core/clients-vendeur/clients-vendeur.models';
import {
  ClientsVendeurService,
} from '../../../core/clients-vendeur/clients-vendeur.service';

@Component({
  selector: 'app-clients-vendeur',
  imports: [
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './clients-vendeur.html',
  styleUrl: './clients-vendeur.scss',
})
export class ClientsVendeur {
  private readonly service = inject(ClientsVendeurService);
  private readonly destroyRef = inject(DestroyRef);

  readonly recherche = new FormControl('', {
    nonNullable: true,
  });

  readonly rechercheAppliquee = signal('');
  readonly pageCourante = signal(1);
  readonly page = signal<PageClientsVendeur | null>(null);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  constructor() {
    this.charger();
  }

  appliquerRecherche(): void {
    if (this.chargement()) {
      return;
    }

    const texte = this.recherche.value.trim();

    this.recherche.setValue(texte);
    this.rechercheAppliquee.set(texte);
    this.pageCourante.set(1);
    this.charger();
  }

  effacerRecherche(): void {
    if (this.chargement()) {
      return;
    }

    this.recherche.setValue('');
    this.appliquerRecherche();
  }

  actualiser(): void {
    this.charger();
  }

  suivante(): void {
    if (this.chargement() || !this.page()?.next) {
      return;
    }

    this.pageCourante.update((numero) => numero + 1);
    this.charger();
  }

  precedente(): void {
    if (
      this.chargement() ||
      !this.page()?.previous ||
      this.pageCourante() <= 1
    ) {
      return;
    }

    this.pageCourante.update((numero) => numero - 1);
    this.charger();
  }

  initiales(nom: string): string {
    const mots = nom.trim().split(/\s+/).filter(Boolean);
    if (mots.length === 0) {
      return '?';
    }
    const premiere = mots[0].charAt(0);
    const seconde = mots.length > 1 ? mots[mots.length - 1].charAt(0) : mots[0].charAt(1);
    return (premiere + seconde).toUpperCase();
  }

  private charger(): void {
    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.page.set(null);

    this.service
      .lister({
        search: this.rechercheAppliquee(),
        page: this.pageCourante(),
        page_size: 10,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false)),
      )
      .subscribe({
        next: (page) => this.page.set(page),
        error: (erreur: unknown) => {
          this.erreur.set(
            messageErreurClientsVendeur(erreur),
          );
        },
      });
  }
}

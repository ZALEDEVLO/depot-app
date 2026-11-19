import { HttpErrorResponse } from '@angular/common/http';
import {
  Component, DestroyRef, computed, effect, inject, input,
  output, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, switchMap, tap } from 'rxjs';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { CatalogueVendeurService } from '../../../core/catalogue-vendeur/catalogue-vendeur.service';
import {
  PreparationStock, SensStock, preparerStock,
} from '../../../core/catalogue-vendeur/stock-produit-vendeur.calcul';
import { StockProduitVendeurService } from '../../../core/catalogue-vendeur/stock-produit-vendeur.service';

@Component({
  selector: 'app-stock-produit-vendeur',
  templateUrl: './stock-produit-vendeur.html',
  styleUrl: './stock-produit-vendeur.scss',
})
export class StockProduitVendeur {
  readonly produit = input.required<ProduitVendeur>();
  readonly actualise = output<ProduitVendeur>();
  private readonly stock = inject(StockProduitVendeurService);
  private readonly catalogue = inject(CatalogueVendeurService);
  private readonly destroyRef = inject(DestroyRef);
  private requete?: Subscription;
  private identifiant: string | null = null;
  private generation = 0;

  readonly sens = signal<SensStock>('ajouter');
  readonly quantite = signal('');
  readonly preparation = signal<PreparationStock | null>(null);
  readonly enCours = signal(false);
  readonly verificationNecessaire = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly bloque = computed(() =>
    this.produit().archive || this.enCours() || this.verificationNecessaire(),
  );

  constructor() {
    effect(() => {
      const produit = this.produit();
      const id = produit.id;
      const stock = produit.stock;
      const archive = produit.archive;
      untracked(() => {
        if (this.identifiant !== id) {
          this.generation += 1;
          this.requete?.unsubscribe();
          this.identifiant = id;
          this.enCours.set(false);
          this.verificationNecessaire.set(false);
          this.sens.set('ajouter');
          this.quantite.set('');
          this.erreur.set('');
          this.information.set('');
          this.preparation.set(null);
        }
        const preparation = this.preparation();
        if (preparation && (archive || preparation.avant !== stock)) {
          this.preparation.set(null);
        }
      });
    });
  }

  saisirQuantite(event: Event): void {
    if (this.bloque()) return;
    this.quantite.set((event.target as HTMLInputElement).value);
    this.invaliderConfirmation();
  }

  choisirSens(event: Event): void {
    if (this.bloque()) return;
    const sens = (event.target as HTMLSelectElement).value;
    if (sens === 'ajouter' || sens === 'retirer') {
      this.sens.set(sens);
      this.invaliderConfirmation();
    }
  }

  preparer(): void {
    if (this.bloque()) return;
    this.erreur.set('');
    this.information.set('');
    this.preparation.set(null);
    try {
      this.preparation.set(preparerStock(this.produit().stock, this.quantite(), this.sens()));
    } catch (erreur) {
      this.erreur.set(erreur instanceof Error ? erreur.message : 'Quantité invalide.');
    }
  }

  annuler(): void {
    if (!this.enCours()) this.preparation.set(null);
  }

  confirmer(): void {
    if (this.bloque()) return;
    const preparation = this.preparation();
    if (!preparation) return;
    try {
      const courante = preparerStock(this.produit().stock, this.quantite(), this.sens());
      if (courante.avant !== preparation.avant || courante.variation !== preparation.variation) {
        this.preparation.set(null);
        this.erreur.set('La saisie ou le stock a changé. Vérifiez de nouveau l’ajustement.');
        return;
      }
    } catch {
      this.preparation.set(null);
      this.erreur.set('Les données ont changé. Préparez de nouveau l’ajustement.');
      return;
    }

    const id = this.produit().id;
    const generation = this.generation;
    let ecritureConfirmee = false;
    this.enCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.preparation.set(null);
    this.requete = this.stock.ajuster(id, preparation.variation).pipe(
      tap(() => { ecritureConfirmee = true; }),
      switchMap(() => this.catalogue.obtenirProduit(id)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.estCourant(id, generation)) this.enCours.set(false);
      }),
    ).subscribe({
      next: (produit) => {
        if (!this.estCourant(id, generation)) return;
        this.quantite.set('');
        this.verificationNecessaire.set(false);
        this.actualise.emit(produit);
        this.information.set(`Ajustement enregistré. Stock relu sur le serveur : ${produit.stock} ${produit.unite_vente}.`);
      },
      error: (erreur: unknown) => {
        if (!this.estCourant(id, generation)) return;
        const refusValidation = !ecritureConfirmee &&
          erreur instanceof HttpErrorResponse && erreur.status === 400;
        this.verificationNecessaire.set(!refusValidation);
        this.erreur.set(ecritureConfirmee
          ? 'L’ajustement a réussi, mais la relecture du stock a échoué. Rechargez le stock avant toute autre opération.'
          : this.messageErreur(erreur));
      },
    });
  }

  recharger(): void {
    if (this.enCours()) return;
    const id = this.produit().id;
    const generation = this.generation;
    this.preparation.set(null);
    this.enCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.requete = this.catalogue.obtenirProduit(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.estCourant(id, generation)) this.enCours.set(false);
      }),
    ).subscribe({
      next: (produit) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(false);
        this.quantite.set('');
        this.actualise.emit(produit);
        this.information.set('Stock rechargé depuis le serveur. Vérifiez-le avant un nouvel ajustement.');
      },
      error: (erreur: unknown) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(true);
        this.erreur.set(this.messageErreur(erreur));
      },
    });
  }

  private estCourant(id: string, generation: number): boolean {
    return this.produit().id === id && this.generation === generation;
  }

  private invaliderConfirmation(): void {
    this.preparation.set(null);
    this.erreur.set('');
    this.information.set('');
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 400) {
        const corps: unknown = erreur.error;
        if (corps && typeof corps === 'object') {
          const messages = Object.values(corps).flatMap((valeur) =>
            typeof valeur === 'string' ? [valeur] : Array.isArray(valeur)
              ? valeur.filter((texte): texte is string => typeof texte === 'string') : [],
          );
          if (messages.length) return messages.join('\n');
        }
        return 'L’ajustement a été refusé. Vérifiez la quantité et rechargez le stock si nécessaire.';
      }
      if (erreur.status === 401 || erreur.status === 403)
        return 'Accès refusé. Connectez-vous avec le compte vendeur actif du dépôt.';
      if (erreur.status === 404) return 'Ce produit est introuvable ou inaccessible.';
      if (erreur.status === 0) return 'Connexion interrompue : le résultat est incertain. Rechargez le stock avant de recommencer.';
    }
    return 'Impossible de confirmer le résultat. Rechargez le stock avant de recommencer.';
  }
}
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
  ActionPublicationProduit, PublicationProduitVendeurService,
} from '../../../core/catalogue-vendeur/publication-produit-vendeur.service';

interface ConfirmationPublication {
  readonly action: ActionPublicationProduit;
  readonly produitId: string;
  readonly publie: boolean;
  readonly archive: boolean;
  readonly nombreImages: number;
}

@Component({
  selector: 'app-publication-produit-vendeur',
  templateUrl: './publication-produit-vendeur.html',
  styleUrl: './publication-produit-vendeur.scss',
})
export class PublicationProduitVendeur {
  readonly produit = input.required<ProduitVendeur>();
  readonly actualise = output<ProduitVendeur>();
  private readonly actions = inject(PublicationProduitVendeurService);
  private readonly catalogue = inject(CatalogueVendeurService);
  private readonly destroyRef = inject(DestroyRef);
  private requete?: Subscription;
  private identifiant: string | null = null;
  private generation = 0;

  readonly confirmation = signal<ConfirmationPublication | null>(null);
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
      const publie = produit.publie;
      const archive = produit.archive;
      const nombreImages = produit.images.length;
      untracked(() => {
        if (this.identifiant !== id) {
          this.generation += 1;
          this.requete?.unsubscribe();
          this.identifiant = id;
          this.enCours.set(false);
          this.verificationNecessaire.set(false);
          this.erreur.set('');
          this.information.set('');
          this.confirmation.set(null);
        }
        const confirmation = this.confirmation();
        if (confirmation && (
          confirmation.publie !== publie || confirmation.archive !== archive ||
          confirmation.nombreImages !== nombreImages
        )) this.confirmation.set(null);
      });
    });
  }

  libelle(action: ActionPublicationProduit): string {
    return { publier: 'Publier le produit', masquer: 'Masquer le produit', archiver: 'Archiver le produit' }[action];
  }

  demander(action: ActionPublicationProduit): void {
    if (this.bloque()) return;
    const produit = this.produit();
    this.erreur.set('');
    this.information.set('');
    this.confirmation.set(null);
    if (!this.actionDisponible(action, produit)) {
      this.erreur.set(action === 'publier' && produit.images.length === 0
        ? 'Ajoutez au moins une photo avant de publier ce produit.'
        : 'Cette action ne correspond pas à l’état actuel du produit. Rechargez la fiche.');
      return;
    }
    this.confirmation.set({
      action, produitId: produit.id, publie: produit.publie,
      archive: produit.archive, nombreImages: produit.images.length,
    });
  }

  annuler(): void {
    if (!this.enCours()) this.confirmation.set(null);
  }

  confirmer(): void {
    if (this.bloque()) return;
    const confirmation = this.confirmation();
    if (!confirmation) return;
    const produit = this.produit();
    if (
      confirmation.produitId !== produit.id || confirmation.publie !== produit.publie ||
      confirmation.archive !== produit.archive || confirmation.nombreImages !== produit.images.length ||
      !this.actionDisponible(confirmation.action, produit)
    ) {
      this.confirmation.set(null);
      this.erreur.set('Le produit a changé. Vérifiez son état et confirmez de nouveau l’action.');
      return;
    }

    const id = produit.id;
    const generation = this.generation;
    const action = confirmation.action;
    let ecritureConfirmee = false;
    this.enCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.confirmation.set(null);
    this.requete = this.actions.executer(id, action).pipe(
      tap(() => { ecritureConfirmee = true; }),
      switchMap(() => this.catalogue.obtenirProduit(id)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.estCourant(id, generation)) this.enCours.set(false);
      }),
    ).subscribe({
      next: (produitActuel) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(false);
        this.actualise.emit(produitActuel);
        this.information.set('L’action a été enregistrée. L’état affiché a été relu sur le serveur.');
      },
      error: (erreur: unknown) => {
        if (!this.estCourant(id, generation)) return;
        const refusValidation = !ecritureConfirmee &&
          erreur instanceof HttpErrorResponse && erreur.status === 400;
        this.verificationNecessaire.set(!refusValidation);
        this.erreur.set(ecritureConfirmee
          ? 'L’action a réussi, mais la relecture du produit a échoué. Rechargez son état avant de continuer.'
          : this.messageErreur(erreur));
      },
    });
  }

  recharger(): void {
    if (this.enCours()) return;
    const id = this.produit().id;
    const generation = this.generation;
    this.confirmation.set(null);
    this.enCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.requete = this.catalogue.obtenirProduit(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.estCourant(id, generation)) this.enCours.set(false);
      }),
    ).subscribe({
      next: (produitActuel) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(false);
        this.actualise.emit(produitActuel);
        this.information.set('L’état du produit a été rechargé depuis le serveur.');
      },
      error: (erreur: unknown) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(true);
        this.erreur.set(this.messageErreur(erreur));
      },
    });
  }

  private actionDisponible(action: ActionPublicationProduit, produit: ProduitVendeur): boolean {
    if (produit.archive) return false;
    if (action === 'publier') return !produit.publie && produit.images.length > 0;
    if (action === 'masquer') return produit.publie;
    return action === 'archiver';
  }

  private estCourant(id: string, generation: number): boolean {
    return this.produit().id === id && this.generation === generation;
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
        return 'L’action a été refusée par le serveur. Vérifiez les informations du produit.';
      }
      if (erreur.status === 401 || erreur.status === 403)
        return 'Accès refusé. Connectez-vous avec le compte vendeur actif du dépôt.';
      if (erreur.status === 404) return 'Ce produit est introuvable ou inaccessible.';
      if (erreur.status === 0)
        return 'Connexion interrompue : le résultat est incertain. Rechargez l’état du produit avant de recommencer.';
    }
    return 'Impossible de confirmer le résultat. Rechargez l’état du produit avant de recommencer.';
  }
}
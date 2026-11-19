import { HttpErrorResponse } from '@angular/common/http';
import {
  Component, DestroyRef, ElementRef, computed, effect, inject,
  input, output, signal, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize, switchMap, tap } from 'rxjs';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { CatalogueVendeurService } from '../../../core/catalogue-vendeur/catalogue-vendeur.service';
import { ImagesProduitVendeurService } from '../../../core/catalogue-vendeur/images-produit-vendeur.service';

@Component({
  selector: 'app-images-produit-vendeur',
  templateUrl: './images-produit-vendeur.html',
  styleUrl: './images-produit-vendeur.scss',
})
export class ImagesProduitVendeur {
  readonly produit = input.required<ProduitVendeur>();
  readonly actualise = output<ProduitVendeur>();
  private readonly images = inject(ImagesProduitVendeurService);
  private readonly catalogue = inject(CatalogueVendeurService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly champFichier = viewChild<ElementRef<HTMLInputElement>>('champFichier');
  private requete?: Subscription;
  private identifiant: string | null = null;
  private generation = 0;

  readonly fichier = signal<File | null>(null);
  readonly texteAlternatif = signal('');
  readonly enCours = signal(false);
  readonly verificationNecessaire = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly suppressionDemandee = signal<string | null>(null);
  readonly bloque = computed(() =>
    this.produit().archive || this.enCours() || this.verificationNecessaire(),
  );

  constructor() {
    effect(() => {
      const id = this.produit().id;
      untracked(() => {
        if (id === this.identifiant) return;
        this.generation += 1;
        this.requete?.unsubscribe();
        this.identifiant = id;
        this.enCours.set(false);
        this.verificationNecessaire.set(false);
        this.erreur.set('');
        this.information.set('');
        this.suppressionDemandee.set(null);
        this.viderSelection();
      });
    });
  }

  selectionner(event: Event): void {
    if (this.bloque()) return;
    const champ = event.target as HTMLInputElement;
    const fichier = champ.files?.[0] ?? null;
    this.erreur.set('');
    this.information.set('');
    this.fichier.set(null);
    if (!fichier) return;
    if (fichier.size === 0 || fichier.size > 5 * 1024 * 1024) {
      this.erreur.set('Choisissez une image non vide de 5 Mio maximum.');
      champ.value = '';
      return;
    }
    if (fichier.type && !['image/jpeg', 'image/png', 'image/webp'].includes(fichier.type)) {
      this.erreur.set('Formats autorisés : JPEG, PNG et WebP.');
      champ.value = '';
      return;
    }
    this.fichier.set(fichier);
  }

  saisirTexte(event: Event): void {
    this.texteAlternatif.set((event.target as HTMLInputElement).value);
  }

  ajouter(): void {
    if (this.bloque()) return;
    const fichier = this.fichier();
    if (!fichier) {
      this.erreur.set('Sélectionnez une photo avant de l’ajouter.');
      return;
    }
    if (this.texteAlternatif().trim().length > 150) {
      this.erreur.set('Le texte alternatif ne doit pas dépasser 150 caractères.');
      return;
    }
    this.executer(
      this.images.ajouter(this.produit().id, fichier, this.texteAlternatif()),
      'La photo a été ajoutée au produit.',
    );
  }

  definirPrincipale(imageId: string): void {
    if (this.bloque()) return;
    const image = this.produit().images.find((item) => item.id === imageId);
    if (!image || image.est_principale) return;
    this.executer(
      this.images.definirPrincipale(this.produit().id, imageId),
      'L’image principale a été modifiée.',
    );
  }

  demanderSuppression(imageId: string): void {
    if (this.bloque()) return;
    if (!this.produit().images.some((item) => item.id === imageId)) return;
    if (this.produit().publie && this.produit().images.length === 1) {
      this.erreur.set('Ajoutez une autre photo avant de supprimer la dernière image d’un produit publié.');
      return;
    }
    this.erreur.set('');
    this.suppressionDemandee.set(imageId);
  }

  confirmerSuppression(): void {
    const id = this.suppressionDemandee();
    if (this.bloque() || !id) return;
    if (!this.produit().images.some((item) => item.id === id)) return;
    if (this.produit().publie && this.produit().images.length === 1) {
      this.erreur.set('Impossible de supprimer la dernière image d’un produit publié.');
      this.suppressionDemandee.set(null);
      return;
    }
    this.executer(
      this.images.supprimer(this.produit().id, id),
      'La photo a été supprimée.',
    );
  }

  recharger(): void {
    if (this.enCours()) return;
    const id = this.produit().id;
    const generation = this.generation;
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
        this.suppressionDemandee.set(null);
        this.viderSelection();
        this.actualise.emit(produit);
        this.information.set('Les photos ont été rechargées depuis le serveur.');
      },
      error: (erreur: unknown) => {
        if (this.estCourant(id, generation)) this.erreur.set(this.messageErreur(erreur));
      },
    });
  }

  private executer(operation: Observable<unknown>, message: string): void {
    const id = this.produit().id;
    const generation = this.generation;
    let ecritureConfirmee = false;
    this.enCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.suppressionDemandee.set(null);
    this.requete = operation.pipe(
      tap(() => { ecritureConfirmee = true; }),
      switchMap(() => this.catalogue.obtenirProduit(id)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.estCourant(id, generation)) this.enCours.set(false);
      }),
    ).subscribe({
      next: (produit) => {
        if (!this.estCourant(id, generation)) return;
        this.verificationNecessaire.set(false);
        this.viderSelection();
        this.actualise.emit(produit);
        this.information.set(message);
      },
      error: (erreur: unknown) => {
        if (!this.estCourant(id, generation)) return;
        const refusValidation = !ecritureConfirmee &&
          erreur instanceof HttpErrorResponse && erreur.status === 400;
        this.verificationNecessaire.set(!refusValidation);
        this.erreur.set(ecritureConfirmee
          ? 'L’opération a réussi, mais la relecture des photos a échoué. Rechargez les photos avant de continuer.'
          : this.messageErreur(erreur));
      },
    });
  }

  private estCourant(id: string, generation: number): boolean {
    return this.produit().id === id && this.generation === generation;
  }

  private viderSelection(): void {
    this.fichier.set(null);
    this.texteAlternatif.set('');
    const champ = this.champFichier();
    if (champ) champ.nativeElement.value = '';
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 400) {
        const corps: unknown = erreur.error;
        if (corps && typeof corps === 'object') {
          const messages = Object.values(corps).flatMap((valeur) =>
            typeof valeur === 'string' ? [valeur] :
            Array.isArray(valeur) ? valeur.filter((texte): texte is string => typeof texte === 'string') : [],
          );
          if (messages.length) return messages.join('\n');
        }
        return 'L’opération a été refusée. Vérifiez la photo et les informations saisies.';
      }
      if (erreur.status === 401 || erreur.status === 403)
        return 'Accès refusé. Connectez-vous avec le compte vendeur actif du dépôt.';
      if (erreur.status === 404) return 'Ce produit ou cette image est introuvable ou inaccessible.';
      if (erreur.status === 413) return 'Le serveur refuse ce fichier : sa taille dépasse la limite autorisée.';
      if (erreur.status === 0) return 'Impossible de joindre le serveur. Vérifiez le résultat avant de recommencer.';
    }
    return 'Impossible de terminer l’opération. Rechargez les photos avant de recommencer.';
  }
}
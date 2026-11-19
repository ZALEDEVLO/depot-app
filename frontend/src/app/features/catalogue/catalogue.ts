import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';

import {
  Subscription,
  finalize,
} from 'rxjs';

import {
  Categorie,
  FiltresProduits,
  PageCatalogue,
  Produit,
} from '../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../core/catalogue/catalogue.service';
import { API_BASE_URL } from '../../core/config/api.config';
import { VisuelCatalogue, cleImageCatalogue, selectionnerImageCatalogue } from './catalogue.images';

import { AjoutPanier } from './components/ajout-panier/ajout-panier';

@Component({
  selector: 'app-catalogue',
  imports: [
    ReactiveFormsModule,
    AjoutPanier,
  ],
  templateUrl: './catalogue.html',
  styleUrl: './catalogue.scss',
})
export class Catalogue {
  private readonly service = inject(CatalogueService);
  private readonly baseApiImages = inject(API_BASE_URL);
  private readonly documentImages = inject(DOCUMENT);
  private readonly imagesIndisponibles = signal<ReadonlySet<string>>(new Set<string>());
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  private requeteProduits?: Subscription;
  private pageCategoriesChargee = 0;

  private filtresAppliques: FiltresProduits = {};

  readonly page = signal<PageCatalogue<Produit> | null>(null);
  readonly pageCourante = signal(1);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  readonly categories = signal<readonly Categorie[]>([]);
  readonly chargementCategories = signal(false);
  readonly erreurCategories = signal('');
  readonly autresCategories = signal(false);

  readonly formulaire = this.formBuilder.nonNullable.group({
    search: '',
    categorie: '',
  });

  constructor() {
    this.chargerCategories();
    this.chargerProduits(1);
  }

  rechercher(): void {
    this.filtresAppliques = {
      search: this.formulaire.controls.search.value.trim(),
      categorie: this.formulaire.controls.categorie.value,
    };

    this.chargerProduits(1);
  }

  selectionnerCategorie(categorieId: string): void {
    this.formulaire.controls.categorie.setValue(categorieId);
    this.rechercher();
  }

  reessayer(): void {
    this.chargerProduits(this.pageCourante());
  }

  suivante(): void {
    if (
      !this.chargement() &&
      this.page()?.next
    ) {
      this.chargerProduits(this.pageCourante() + 1);
    }
  }

  precedente(): void {
    if (
      !this.chargement() &&
      this.page()?.previous &&
      this.pageCourante() > 1
    ) {
      this.chargerProduits(this.pageCourante() - 1);
    }
  }

  chargerCategories(): void {
    if (this.chargementCategories()) {
      return;
    }

    const prochainePage = this.pageCategoriesChargee + 1;

    this.chargementCategories.set(true);
    this.erreurCategories.set('');

    this.service
      .listerCategories({
        page: prochainePage,
        page_size: 100,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargementCategories.set(false);
        }),
      )
      .subscribe({
        next: (reponse) => {
          const categoriesParId = new Map(
            this.categories().map(
              (categorie) => [categorie.id, categorie],
            ),
          );

          for (const categorie of reponse.results) {
            categoriesParId.set(categorie.id, categorie);
          }

          this.categories.set([
            ...categoriesParId.values(),
          ]);
          this.pageCategoriesChargee = prochainePage;
          this.autresCategories.set(
            reponse.next !== null,
          );
        },
        error: () => {
          this.erreurCategories.set(
            'Impossible de charger les catégories.',
          );
        },
      });
  }

  visuelProduit(produit: Produit): VisuelCatalogue | null {
    return selectionnerImageCatalogue(produit, this.baseApiImages, this.documentImages.baseURI, this.imagesIndisponibles());
  }

  signalerErreurImage(produitId: string, url: string): void {
    const cle = cleImageCatalogue(produitId, url);
    if (this.imagesIndisponibles().has(cle)) return;
    this.imagesIndisponibles.update((courantes) => new Set([...courantes, cle]));
  }

  stockDisponible(produit: Produit): boolean {
    return Number(produit.stock) > 0;
  }

  private chargerProduits(numeroPage: number): void {
    this.requeteProduits?.unsubscribe();

    this.chargement.set(true);
    this.erreur.set('');
    this.page.set(null);
    this.pageCourante.set(numeroPage);

    this.requeteProduits = this.service
      .listerProduits({
        ...this.filtresAppliques,
        page: numeroPage,
        page_size: 20,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
        }),
      )
      .subscribe({
        next: (reponse) => {
          this.page.set(reponse);
        },
        error: (erreur: unknown) => {
          this.erreur.set(
            this.messageErreur(erreur),
          );
        },
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) {
        return 'Impossible de joindre le serveur.';
      }

      if (
        erreur.status === 401 ||
        erreur.status === 403
      ) {
        return (
          'Accès au catalogue refusé. ' +
          'Vérifiez votre connexion avec un compte client ' +
          'rattaché à un dépôt actif.'
        );
      }

      if (erreur.status === 404) {
        return (
          'Cette page du catalogue n’est plus disponible. ' +
          'Relancez une recherche.'
        );
      }
    }

    return (
      'Impossible de charger les produits. ' +
      'Veuillez réessayer.'
    );
  }
}

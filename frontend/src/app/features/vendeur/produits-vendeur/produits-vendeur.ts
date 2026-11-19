import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import {
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  messageErreurCatalogueVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.erreurs';
import {
  CategorieVendeur,
  PageProduitsVendeur,
  ProduitVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import {
  CatalogueVendeurService,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.service';

interface FiltresAppliques {
  readonly search: string;
  readonly categorie: string;
  readonly inclure_archives: boolean;
}

@Component({
  selector: 'app-produits-vendeur',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './produits-vendeur.html',
  styleUrl: './produits-vendeur.scss',
})
export class ProduitsVendeur {
  private readonly service = inject(CatalogueVendeurService);
  private readonly destroyRef = inject(DestroyRef);

  readonly recherche = new FormControl('', {
    nonNullable: true,
  });

  readonly categorie = new FormControl('', {
    nonNullable: true,
  });

  readonly inclureArchives = new FormControl(false, {
    nonNullable: true,
  });

  readonly categories =
    signal<readonly CategorieVendeur[]>([]);

  readonly chargementCategories = signal(false);
  readonly erreurCategories = signal('');

  readonly page =
    signal<PageProduitsVendeur | null>(null);

  readonly pageCourante = signal(1);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  readonly filtresAppliques = signal<FiltresAppliques>({
    search: '',
    categorie: '',
    inclure_archives: false,
  });

  constructor() {
    this.chargerCategories();
    this.chargerProduits();
  }

  chargerCategories(): void {
    if (this.chargementCategories()) {
      return;
    }

    this.chargementCategories.set(true);
    this.erreurCategories.set('');

    this.service
      .toutesCategories()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargementCategories.set(false);
        }),
      )
      .subscribe({
        next: (categories) => {
          this.categories.set(categories);
        },
        error: (erreur: unknown) => {
          this.erreurCategories.set(
            'Catégories indisponibles. ' +
            messageErreurCatalogueVendeur(erreur),
          );
        },
      });
  }

  appliquerFiltres(): void {
    if (this.chargement()) {
      return;
    }

    const search = this.recherche.value.trim();

    this.recherche.setValue(search);

    this.filtresAppliques.set({
      search,
      categorie: this.categorie.value,
      inclure_archives: this.inclureArchives.value,
    });

    this.pageCourante.set(1);
    this.chargerProduits();
  }

  reinitialiser(): void {
    if (this.chargement()) {
      return;
    }

    this.recherche.setValue('');
    this.categorie.setValue('');
    this.inclureArchives.setValue(false);

    this.appliquerFiltres();
  }

  actualiser(): void {
    this.chargerProduits();
  }

  suivante(): void {
    if (
      this.chargement() ||
      !this.page()?.next
    ) {
      return;
    }

    this.pageCourante.update(
      (numero) => numero + 1,
    );

    this.chargerProduits();
  }

  precedente(): void {
    if (
      this.chargement() ||
      !this.page()?.previous ||
      this.pageCourante() <= 1
    ) {
      return;
    }

    this.pageCourante.update(
      (numero) => numero - 1,
    );

    this.chargerProduits();
  }

  nomCategorieAppliquee(): string {
    const id = this.filtresAppliques().categorie;

    if (!id) {
      return 'Toutes';
    }

    return (
      this.categories().find(
        (categorie) => categorie.id === id,
      )?.nom ?? id
    );
  }

  private chargerProduits(): void {
    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.page.set(null);

    this.service
      .listerProduits({
        ...this.filtresAppliques(),
        page: this.pageCourante(),
        page_size: 10,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
        }),
      )
      .subscribe({
        next: (page) => {
          this.page.set(page);
        },
        error: (erreur: unknown) => {
          this.erreur.set(
            messageErreurCatalogueVendeur(erreur),
          );
        },
      });
  }

  readonly imagesIndisponibles = signal<ReadonlySet<string>>(new Set<string>());

  imageProduit(produit: ProduitVendeur): string | null {
    const principale = produit.images.find((image) => image.est_principale && image.image);
    const premiere = produit.images.find((image) => Boolean(image.image));
    const url = principale?.image || premiere?.image || null;
    return url && !this.imagesIndisponibles().has(url) ? url : null;
  }

  signalerImageIndisponible(produit: ProduitVendeur): void {
    const url = this.imageProduit(produit);
    if (url) {
      this.imagesIndisponibles.update((connues) => new Set([...connues, url]));
    }
  }

}

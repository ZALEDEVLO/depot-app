import { HttpErrorResponse } from '@angular/common/http';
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
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  messageErreurCatalogueVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.erreurs';
import {
  CategorieVendeur,
  ProduitVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import {
  CatalogueVendeurService,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.service';
import {
  ProduitsVendeurEcritureService,
} from '../../../core/catalogue-vendeur/produits-vendeur.ecriture.service';

function decimalValide(
  chiffresEntiers: number,
  decimales: number,
  strictementPositif = false,
): ValidatorFn {
  const format = new RegExp(
    `^\\d{1,${chiffresEntiers}}(?:\\.\\d{1,${decimales}})?$`,
  );

  return (controle: AbstractControl) => {
    const texte = String(controle.value ?? '')
      .trim()
      .replace(',', '.');

    if (!texte) {
      return null;
    }

    if (!format.test(texte)) {
      return { decimalInvalide: true };
    }

    if (strictementPositif && !/[1-9]/.test(texte)) {
      return { decimalInvalide: true };
    }

    return null;
  };
}

@Component({
  selector: 'app-creation-produit-vendeur',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './creation-produit-vendeur.html',
  styleUrl: './creation-produit-vendeur.scss',
})
export class CreationProduitVendeurPage {
  private readonly catalogue = inject(CatalogueVendeurService);
  private readonly ecriture = inject(ProduitsVendeurEcritureService);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = signal<readonly CategorieVendeur[]>([]);
  readonly chargementCategories = signal(false);
  readonly erreurCategories = signal('');

  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly validationDemandee = signal(false);
  readonly verificationNecessaire = signal(false);
  readonly produitCree = signal<ProduitVendeur | null>(null);

  readonly formulaire = new FormGroup({
    categorie_id: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    reference: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    nom: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    description: new FormControl('', {
      nonNullable: true,
    }),
    prix: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, decimalValide(10, 2)],
    }),
    unite_vente: new FormControl('piece', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(30)],
    }),
    quantite_minimale: new FormControl('1.000', {
      nonNullable: true,
      validators: [Validators.required, decimalValide(9, 3, true)],
    }),
    pas_quantite: new FormControl('1.000', {
      nonNullable: true,
      validators: [Validators.required, decimalValide(9, 3, true)],
    }),
    seuil_alerte_stock: new FormControl('0.000', {
      nonNullable: true,
      validators: [Validators.required, decimalValide(9, 3)],
    }),
    stock_initial: new FormControl('0.000', {
      nonNullable: true,
      validators: [Validators.required, decimalValide(9, 3)],
    }),
  });

  constructor() {
    this.chargerCategories();
  }

  chargerCategories(): void {
    if (this.chargementCategories() || this.envoi()) {
      return;
    }

    this.chargementCategories.set(true);
    this.erreurCategories.set('');

    this.catalogue.toutesCategories()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargementCategories.set(false)),
      )
      .subscribe({
        next: (categories) => {
          this.categories.set(
            categories.filter((categorie) => categorie.active),
          );
        },
        error: (erreur: unknown) => {
          this.erreurCategories.set(
            messageErreurCatalogueVendeur(erreur),
          );
        },
      });
  }

  enregistrer(): void {
    if (
      this.envoi() ||
      this.chargementCategories() ||
      this.erreurCategories() ||
      this.verificationNecessaire() ||
      this.produitCree()
    ) {
      return;
    }

    this.validationDemandee.set(true);
    this.erreur.set('');

    for (const nom of [
      'reference',
      'nom',
      'description',
      'unite_vente',
    ] as const) {
      const controle = this.formulaire.controls[nom];
      controle.setValue(controle.value.trim());
    }

    for (const nom of [
      'prix',
      'quantite_minimale',
      'pas_quantite',
      'seuil_alerte_stock',
      'stock_initial',
    ] as const) {
      const controle = this.formulaire.controls[nom];
      controle.setValue(
        controle.value.trim().replace(',', '.'),
      );
    }

    this.formulaire.markAllAsTouched();

    if (this.formulaire.invalid) {
      return;
    }

    const donnees = this.formulaire.getRawValue();

    if (
      !this.categories().some(
        (categorie) => categorie.id === donnees.categorie_id,
      )
    ) {
      this.erreur.set('Choisissez une catégorie active disponible.');
      return;
    }

    this.envoi.set(true);
    this.formulaire.disable();

    this.ecriture.creer(donnees)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.envoi.set(false);
          this.formulaire.enable();
        }),
      )
      .subscribe({
        next: (produit) => {
          this.produitCree.set(produit);
        },
        error: (erreur: unknown) => {
          this.erreur.set(this.messageErreurEcriture(erreur));

          if (
            !(erreur instanceof HttpErrorResponse) ||
            erreur.status !== 400
          ) {
            this.verificationNecessaire.set(true);
          }
        },
      });
  }

  private messageErreurEcriture(erreur: unknown): string {
    if (
      erreur instanceof HttpErrorResponse &&
      erreur.status === 400
    ) {
      const corps: unknown = erreur.error;

      if (typeof corps === 'object' && corps !== null) {
        const messages: string[] = [];

        for (const [champ, valeur] of Object.entries(corps)) {
          const textes = Array.isArray(valeur)
            ? valeur.filter(
              (texte): texte is string => typeof texte === 'string',
            )
            : typeof valeur === 'string'
              ? [valeur]
              : [];

          if (textes.length) {
            messages.push(`${champ} : ${textes.join(' ')}`);
          }
        }

        if (messages.length) {
          return messages.join('\n');
        }
      }

      return 'La création a été refusée. Vérifiez les informations.';
    }

    return messageErreurCatalogueVendeur(erreur);
  }
}

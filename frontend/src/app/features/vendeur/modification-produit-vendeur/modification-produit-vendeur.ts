import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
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
import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';

import {
  Subscription,
  distinctUntilChanged,
  finalize,
  forkJoin,
  map,
} from 'rxjs';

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
  CreationProduitVendeur,
  ModificationProduitVendeur,
  ProduitsVendeurEcritureService,
} from '../../../core/catalogue-vendeur/produits-vendeur.ecriture.service';

type ValeursProduit = Omit<
  CreationProduitVendeur,
  'stock_initial'
>;

type ChampSaisie = Exclude<
  keyof ValeursProduit,
  'categorie_id'
>;

interface DefinitionChamp {
  readonly cle: ChampSaisie;
  readonly libelle: string;
  readonly decimal?: boolean;
  readonly multiligne?: boolean;
  readonly longueurMax?: number;
  readonly aide: string;
}

const CHAMPS_DECIMAUX: readonly ChampSaisie[] = [
  'prix',
  'quantite_minimale',
  'pas_quantite',
  'seuil_alerte_stock',
];

function decimalValide(
  chiffresEntiers: number,
  decimales: number,
  strictementPositif = false,
): ValidatorFn {
  const format = new RegExp(
    `^\\d{1,${chiffresEntiers}}(?:\\.\\d{1,${decimales}})?$`,
  );

  return (controle: AbstractControl) => {
    const valeur = String(controle.value ?? '')
      .trim()
      .replace(',', '.');

    if (!valeur) {
      return null;
    }

    if (!format.test(valeur)) {
      return { decimalInvalide: true };
    }

    if (strictementPositif && !/[1-9]/.test(valeur)) {
      return { decimalInvalide: true };
    }

    return null;
  };
}

function decimalComparable(valeur: string): string {
  const [partieEntiere, partieDecimale = ''] = valeur
    .trim()
    .replace(',', '.')
    .split('.');

  const entier = partieEntiere.replace(/^0+(?=\d)/, '');
  const fraction = partieDecimale.replace(/0+$/, '');

  return fraction ? `${entier}.${fraction}` : entier;
}

@Component({
  selector: 'app-modification-produit-vendeur',
  imports: [
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './modification-produit-vendeur.html',
  styleUrl: './modification-produit-vendeur.scss',
})
export class ModificationProduitVendeurPage {
  private readonly catalogue = inject(CatalogueVendeurService);
  private readonly ecriture = inject(ProduitsVendeurEcritureService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private produitId: string | null = null;
  private lecture?: Subscription;
  private generation = 0;

  readonly produit = signal<ProduitVendeur | null>(null);
  readonly categories = signal<readonly CategorieVendeur[]>([]);
  readonly chargement = signal(false);
  readonly envoi = signal(false);

  readonly erreurChargement = signal('');
  readonly erreurEnregistrement = signal('');
  readonly information = signal('');
  readonly verificationNecessaire = signal(false);
  readonly identifiantValide = signal(false);

  readonly categoriesActives = computed(() =>
    this.categories().filter((categorie) => categorie.active),
  );

  readonly categorieCouranteActive = computed(() => {
    const produit = this.produit();

    return produit !== null && this.categoriesActives().some(
      (categorie) => categorie.id === produit.categorie_id,
    );
  });

  readonly champs: readonly DefinitionChamp[] = [
    {
      cle: 'reference',
      libelle: 'Référence',
      longueurMax: 50,
      aide: 'Obligatoire, 50 caractères maximum.',
    },
    {
      cle: 'nom',
      libelle: 'Nom',
      longueurMax: 150,
      aide: 'Obligatoire, 150 caractères maximum.',
    },
    {
      cle: 'description',
      libelle: 'Description',
      multiligne: true,
      aide: 'Facultative.',
    },
    {
      cle: 'prix',
      libelle: 'Prix',
      decimal: true,
      aide: 'Nombre positif ou nul : 10 chiffres entiers et 2 décimales maximum.',
    },
    {
      cle: 'unite_vente',
      libelle: 'Unité de vente',
      longueurMax: 30,
      aide: 'Obligatoire, 30 caractères maximum.',
    },
    {
      cle: 'quantite_minimale',
      libelle: 'Quantité minimale',
      decimal: true,
      aide: 'Au moins 0.001 : 9 chiffres entiers et 3 décimales maximum.',
    },
    {
      cle: 'pas_quantite',
      libelle: 'Pas de quantité',
      decimal: true,
      aide: 'Au moins 0.001 : 9 chiffres entiers et 3 décimales maximum.',
    },
    {
      cle: 'seuil_alerte_stock',
      libelle: 'Seuil d’alerte stock',
      decimal: true,
      aide: 'Nombre positif ou nul : 9 chiffres entiers et 3 décimales maximum.',
    },
  ];

  readonly formulaire = new FormGroup({
    categorie_id: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    reference: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(50),
      ],
    }),
    nom: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(150),
      ],
    }),
    description: new FormControl('', {
      nonNullable: true,
    }),
    prix: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        decimalValide(10, 2),
      ],
    }),
    unite_vente: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(30),
      ],
    }),
    quantite_minimale: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        decimalValide(9, 3, true),
      ],
    }),
    pas_quantite: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        decimalValide(9, 3, true),
      ],
    }),
    seuil_alerte_stock: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        decimalValide(9, 3),
      ],
    }),
  });

  constructor() {
    this.route.paramMap
      .pipe(
        map((parametres) => parametres.get('id')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => {
        this.generation += 1;
        this.lecture?.unsubscribe();

        this.produitId = null;
        this.produit.set(null);
        this.categories.set([]);
        this.chargement.set(false);
        this.envoi.set(false);
        this.erreurChargement.set('');
        this.erreurEnregistrement.set('');
        this.information.set('');
        this.verificationNecessaire.set(false);
        this.identifiantValide.set(false);
        this.formulaire.enable();
        this.formulaire.reset();

        const uuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (id === null || !uuid.test(id)) {
          this.erreurChargement.set(
            'L’identifiant du produit est invalide.',
          );
          return;
        }

        this.produitId = id;
        this.identifiantValide.set(true);
        this.recharger();
      });
  }

  recharger(): void {
    const id = this.produitId;

    if (id === null || this.chargement() || this.envoi()) {
      return;
    }

    const generation = this.generation;

    this.chargement.set(true);
    this.erreurChargement.set('');
    this.erreurEnregistrement.set('');
    this.information.set('');
    this.produit.set(null);
    this.categories.set([]);

    this.lecture = forkJoin({
      produit: this.catalogue.obtenirProduit(id),
      categories: this.catalogue.toutesCategories(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.generation === generation) {
            this.chargement.set(false);
          }
        }),
      )
      .subscribe({
        next: ({ produit, categories }) => {
          if (this.generation !== generation) {
            return;
          }

          this.categories.set(categories);
          this.appliquerProduit(produit);
          this.verificationNecessaire.set(false);
        },
        error: (erreur: unknown) => {
          if (this.generation === generation) {
            this.erreurChargement.set(
              messageErreurCatalogueVendeur(erreur),
            );
          }
        },
      });
  }

  enregistrer(): void {
    const produit = this.produit();

    if (
      produit === null ||
      produit.archive ||
      this.chargement() ||
      this.envoi() ||
      this.verificationNecessaire()
    ) {
      return;
    }

    this.erreurEnregistrement.set('');
    this.information.set('');

    for (const champ of this.champs) {
      const controle = this.formulaire.controls[champ.cle];

      controle.setValue(
        champ.decimal
          ? controle.value.trim().replace(',', '.')
          : controle.value.trim(),
      );
    }

    this.formulaire.markAllAsTouched();

    if (this.formulaire.invalid) {
      this.erreurEnregistrement.set(
        'Vérifiez les champs signalés avant d’enregistrer.',
      );
      return;
    }

    const valeurs = this.formulaire.getRawValue();

    if (
      valeurs.categorie_id !== produit.categorie_id &&
      !this.categoriesActives().some(
        (categorie) => categorie.id === valeurs.categorie_id,
      )
    ) {
      this.erreurEnregistrement.set(
        'La nouvelle catégorie doit être une catégorie active disponible.',
      );
      return;
    }

    const initiales = this.valeursProduit(produit);
    let modifications: ModificationProduitVendeur = {};

    for (
      const cle of Object.keys(valeurs) as (keyof ValeursProduit)[]
      ) {
      const estDecimal = CHAMPS_DECIMAUX.some(
        (champ) => champ === cle,
      );

      const valeur = valeurs[cle];
      const initiale = initiales[cle];

      const identique = estDecimal
        ? decimalComparable(valeur) === decimalComparable(initiale)
        : valeur === initiale;

      if (!identique) {
        modifications = {
          ...modifications,
          [cle]: valeur,
        };
      }
    }

    if (Object.keys(modifications).length === 0) {
      this.information.set('Aucune modification à enregistrer.');
      return;
    }

    const generation = this.generation;

    this.envoi.set(true);
    this.formulaire.disable();

    this.ecriture.modifier(produit.id, modifications)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.generation === generation) {
            this.envoi.set(false);
            this.formulaire.enable();
          }
        }),
      )
      .subscribe({
        next: (reponse) => {
          if (this.generation !== generation) {
            return;
          }

          this.appliquerProduit(reponse);
          this.information.set(
            'Les modifications du produit ont été enregistrées.',
          );
        },
        error: (erreur: unknown) => {
          if (this.generation !== generation) {
            return;
          }

          this.erreurEnregistrement.set(
            this.messageErreurEcriture(erreur),
          );

          if (
            !(erreur instanceof HttpErrorResponse) ||
            erreur.status !== 400
          ) {
            this.verificationNecessaire.set(true);
          }
        },
      });
  }

  private valeursProduit(produit: ProduitVendeur): ValeursProduit {
    return {
      categorie_id: produit.categorie_id,
      reference: produit.reference,
      nom: produit.nom,
      description: produit.description,
      prix: produit.prix,
      unite_vente: produit.unite_vente,
      quantite_minimale: produit.quantite_minimale,
      pas_quantite: produit.pas_quantite,
      seuil_alerte_stock: produit.seuil_alerte_stock,
    };
  }

  private appliquerProduit(produit: ProduitVendeur): void {
    this.produit.set(produit);
    this.formulaire.reset(this.valeursProduit(produit));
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
              (texte): texte is string =>
                typeof texte === 'string',
            )
            : typeof valeur === 'string'
              ? [valeur]
              : [];

          if (textes.length > 0) {
            messages.push(`${champ} : ${textes.join(' ')}`);
          }
        }

        if (messages.length > 0) {
          return messages.join('\n');
        }
      }

      return 'La modification a été refusée.';
    }

    return messageErreurCatalogueVendeur(erreur);
  }
}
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
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { finalize } from 'rxjs';

import {
  messageErreurCatalogueVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.erreurs';
import {
  CategorieVendeur,
  PageCategoriesVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import {
  CategoriesVendeurService,
} from '../../../core/categories-vendeur/categories-vendeur.service';

interface ConfirmationEtatCategorie {
  readonly id: string;
  readonly nom: string;
  readonly activation: boolean;
}

@Component({
  selector: 'app-categories-vendeur',
  imports: [ReactiveFormsModule],
  templateUrl: './categories-vendeur.html',
  styleUrl: './categories-vendeur.scss',
})
export class CategoriesVendeur {
  private readonly service = inject(CategoriesVendeurService);
  private readonly destroyRef = inject(DestroyRef);

  readonly imagesIndisponibles = signal<ReadonlySet<string>>(new Set<string>());

  imageCategorie(categorie: CategorieVendeur): string | null {
    const url = categorie.image;
    return url && !this.imagesIndisponibles().has(url) ? url : null;
  }

  signalerImageIndisponible(categorie: CategorieVendeur): void {
    const url = this.imageCategorie(categorie);
    if (url) { this.imagesIndisponibles.update(connues => new Set([...connues, url])); }
  }

  readonly page = signal<PageCategoriesVendeur | null>(null);
  readonly pageCourante = signal(1);
  readonly chargement = signal(false);
  readonly envoi = signal(false);

  readonly erreurListe = signal('');
  readonly erreurFormulaire = signal('');
  readonly erreurAction = signal('');
  readonly information = signal('');

  readonly verificationNecessaire = signal(false);
  readonly formulaireOuvert = signal(false);
  readonly editionId = signal<string | null>(null);

  readonly confirmation =
    signal<ConfirmationEtatCategorie | null>(null);

  readonly formulaire = new FormGroup({
    nom: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(100),
      ],
    }),
    description: new FormControl('', {
      nonNullable: true,
    }),
    ordre_affichage: new FormControl(0, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(0),
        Validators.pattern(/^\d+$/),
      ],
    }),
  });

  constructor() {
    this.chargerListe();
  }

  nouvelleCategorie(): void {
    if (
      this.envoi() ||
      this.chargement() ||
      this.verificationNecessaire() ||
      this.confirmation() !== null
    ) {
      return;
    }

    this.editionId.set(null);
    this.formulaire.reset({
      nom: '',
      description: '',
      ordre_affichage: 0,
    });
    this.erreurFormulaire.set('');
    this.information.set('');
    this.formulaireOuvert.set(true);
  }

  modifierCategorie(categorie: CategorieVendeur): void {
    if (
      this.envoi() ||
      this.chargement() ||
      this.verificationNecessaire() ||
      this.confirmation() !== null
    ) {
      return;
    }

    this.editionId.set(categorie.id);
    this.formulaire.reset({
      nom: categorie.nom,
      description: categorie.description,
      ordre_affichage: categorie.ordre_affichage,
    });
    this.erreurFormulaire.set('');
    this.information.set('');
    this.formulaireOuvert.set(true);
  }

  fermerFormulaire(): void {
    if (this.envoi()) {
      return;
    }

    this.formulaireOuvert.set(false);
    this.editionId.set(null);
    this.erreurFormulaire.set('');
  }

  enregistrer(): void {
    if (
      !this.formulaireOuvert() ||
      this.envoi() ||
      this.chargement() ||
      this.verificationNecessaire() ||
      this.confirmation() !== null
    ) {
      return;
    }

    this.formulaire.controls.nom.setValue(
      this.formulaire.controls.nom.value.trim(),
    );

    this.formulaire.controls.description.setValue(
      this.formulaire.controls.description.value.trim(),
    );

    this.formulaire.markAllAsTouched();
    this.erreurFormulaire.set('');

    if (this.formulaire.invalid) {
      return;
    }

    const donnees = this.formulaire.getRawValue();
    const id = this.editionId();

    this.envoi.set(true);
    this.information.set('');
    this.formulaire.disable();

    const demande = id
      ? this.service.modifier(id, donnees)
      : this.service.creer(donnees);

    demande
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.envoi.set(false);
          this.formulaire.enable();
        }),
      )
      .subscribe({
        next: (categorie) => {
          this.formulaireOuvert.set(false);
          this.editionId.set(null);

          this.information.set(
            id
              ? `La catégorie « ${categorie.nom} » a été modifiée.`
              : `La catégorie « ${categorie.nom} » a été créée.`,
          );

          if (!id) {
            this.pageCourante.set(1);
          }

          this.chargerListe();
        },
        error: (erreur: unknown) => {
          this.erreurFormulaire.set(
            this.messageErreurEcriture(erreur),
          );
          this.marquerVerificationSiNecessaire(erreur);
        },
      });
  }

  demanderChangementEtat(categorie: CategorieVendeur): void {
    if (
      this.envoi() ||
      this.chargement() ||
      this.verificationNecessaire() ||
      this.formulaireOuvert() ||
      this.confirmation() !== null
    ) {
      return;
    }

    const categorieAffichee = this.page()?.results.find(
      (element) => element.id === categorie.id,
    );

    if (!categorieAffichee) {
      return;
    }

    this.erreurAction.set('');
    this.information.set('');

    this.confirmation.set({
      id: categorieAffichee.id,
      nom: categorieAffichee.nom,
      activation: !categorieAffichee.active,
    });
  }

  annulerChangementEtat(): void {
    if (this.envoi()) {
      return;
    }

    this.confirmation.set(null);
    this.erreurAction.set('');
  }

  confirmerChangementEtat(): void {
    const action = this.confirmation();

    if (
      action === null ||
      this.envoi() ||
      this.chargement() ||
      this.verificationNecessaire() ||
      this.formulaireOuvert()
    ) {
      return;
    }

    this.envoi.set(true);
    this.erreurAction.set('');
    this.information.set('');

    const demande = action.activation
      ? this.service.activer(action.id)
      : this.service.desactiver(action.id);

    demande
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.envoi.set(false)),
      )
      .subscribe({
        next: (categorie) => {
          this.confirmation.set(null);

          this.information.set(
            `La catégorie « ${categorie.nom} » a été ` +
            (categorie.active ? 'activée.' : 'désactivée.'),
          );

          this.chargerListe();
        },
        error: (erreur: unknown) => {
          this.erreurAction.set(
            this.messageErreurEcriture(erreur),
          );
          this.marquerVerificationSiNecessaire(erreur);
        },
      });
  }

  actualiser(): void {
    if (this.envoi() || this.chargement()) {
      return;
    }

    this.confirmation.set(null);
    this.erreurAction.set('');
    this.chargerListe();
  }

  suivante(): void {
    if (
      this.chargement() ||
      this.envoi() ||
      this.confirmation() !== null ||
      !this.page()?.next
    ) {
      return;
    }

    this.pageCourante.update((numero) => numero + 1);
    this.chargerListe();
  }

  precedente(): void {
    if (
      this.chargement() ||
      this.envoi() ||
      this.confirmation() !== null ||
      !this.page()?.previous ||
      this.pageCourante() <= 1
    ) {
      return;
    }

    this.pageCourante.update((numero) => numero - 1);
    this.chargerListe();
  }

  private chargerListe(): void {
    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreurListe.set('');
    this.page.set(null);

    this.service
      .lister(this.pageCourante())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false)),
      )
      .subscribe({
        next: (page) => {
          this.page.set(page);

          if (this.verificationNecessaire()) {
            this.formulaireOuvert.set(false);
            this.editionId.set(null);
            this.erreurFormulaire.set('');
            this.confirmation.set(null);
            this.erreurAction.set('');

            this.information.set(
              'Liste actualisée. Vérifiez les catégories avant ' +
              'de commencer une nouvelle opération.',
            );

            this.verificationNecessaire.set(false);
          }
        },
        error: (erreur: unknown) => {
          this.erreurListe.set(
            messageErreurCatalogueVendeur(erreur),
          );
        },
      });
  }

  private marquerVerificationSiNecessaire(erreur: unknown): void {
    if (
      !(erreur instanceof HttpErrorResponse) ||
      erreur.status !== 400
    ) {
      this.verificationNecessaire.set(true);
    }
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

      return 'Les informations de la catégorie ont été refusées.';
    }

    return (
      messageErreurCatalogueVendeur(erreur) +
      ' Le résultat de l’opération doit être vérifié dans la liste.'
    );
  }
}

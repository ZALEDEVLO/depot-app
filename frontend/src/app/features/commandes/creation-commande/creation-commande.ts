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
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  Commande,
  CreationCommande,
  PageCommandes,
} from '../../../core/commandes/commandes.models';
import { CommandesService } from '../../../core/commandes/commandes.service';
import { Panier } from '../../../core/panier/panier.models';
import { PanierService } from '../../../core/panier/panier.service';

@Component({
  selector: 'app-creation-commande',
  imports: [
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './creation-commande.html',
  styleUrl: './creation-commande.scss',
})
export class CreationCommandePage {
  private readonly paniers = inject(PanierService);
  private readonly commandes = inject(CommandesService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly panier = signal<Panier | null>(null);
  readonly commande = signal<Commande | null>(null);

  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly resultatIncertain = signal(false);

  readonly confirmation =
    signal<CreationCommande | null>(null);

  readonly verification = signal(false);
  readonly erreurVerification = signal('');
  readonly commandesRecentes =
    signal<PageCommandes | null>(null);

  readonly formulaire = this.formBuilder.nonNullable.group({
    nom_destinataire: [
      '',
      [
        Validators.required,
        Validators.maxLength(150),
      ],
    ],
    telephone_contact: [
      '',
      [
        Validators.required,
        Validators.maxLength(30),
      ],
    ],
    commentaire_client: [
      '',
      Validators.maxLength(2000),
    ],
  });

  constructor() {
    this.actualiserPanier();
  }

  actualiserPanier(): void {
    if (
      this.chargement() ||
      this.envoi() ||
      this.resultatIncertain() ||
      this.commande() !== null
    ) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.confirmation.set(null);
    this.panier.set(null);

    this.paniers
      .consulter()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
        }),
      )
      .subscribe({
        next: (panier) => {
          this.panier.set(panier);
        },
        error: (erreur: unknown) => {
          this.erreur.set(
            this.messageErreur(erreur),
          );
        },
      });
  }

  preparer(): void {
    if (!this.creationAutorisee()) {
      return;
    }

    this.erreur.set('');

    const donnees = this.formulaire.getRawValue();

    this.formulaire.setValue({
      nom_destinataire: donnees.nom_destinataire.trim(),
      telephone_contact: donnees.telephone_contact.trim(),
      commentaire_client: donnees.commentaire_client.trim(),
    });

    if (this.formulaire.invalid) {
      this.formulaire.markAllAsTouched();
      return;
    }

    this.confirmation.set(
      this.formulaire.getRawValue(),
    );
  }

  annulerConfirmation(): void {
    if (!this.envoi()) {
      this.confirmation.set(null);
    }
  }

  confirmer(): void {
    const donnees = this.confirmation();

    if (
      donnees === null ||
      !this.creationAutorisee()
    ) {
      return;
    }

    this.confirmation.set(null);
    this.envoi.set(true);
    this.erreur.set('');

    this.commandes
      .creerDepuisPanier(donnees)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.envoi.set(false);
        }),
      )
      .subscribe({
        next: (commande) => {
          this.commande.set(commande);
          this.panier.set(null);
        },
        error: (erreur: unknown) => {
          if (
            !(erreur instanceof HttpErrorResponse) ||
            erreur.status === 0 ||
            erreur.status >= 500
          ) {
            this.resultatIncertain.set(true);
            this.erreur.set(
              'La création n’a pas pu être confirmée. ' +
              'La commande a peut-être été enregistrée. ' +
              'Ne recommencez pas avant de vérifier vos commandes.',
            );
          } else {
            this.erreur.set(
              this.messageErreur(erreur),
            );

            this.panier.set(null);
          }
        },
      });
  }

  verifierCommandes(): void {
    if (
      !this.resultatIncertain() ||
      this.verification()
    ) {
      return;
    }

    this.verification.set(true);
    this.erreurVerification.set('');

    this.commandes
      .lister({
        page: 1,
        page_size: 20,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.verification.set(false);
        }),
      )
      .subscribe({
        next: (page) => {
          this.commandesRecentes.set(page);
        },
        error: () => {
          this.erreurVerification.set(
            'Impossible de consulter vos dernières commandes.',
          );
        },
      });
  }

  private creationAutorisee(): boolean {
    const panier = this.panier();

    return (
      !this.chargement() &&
      !this.envoi() &&
      !this.resultatIncertain() &&
      this.commande() === null &&
      panier !== null &&
      panier.articles.length > 0 &&
      panier.peut_commander
    );
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (
        erreur.status === 401 ||
        erreur.status === 403
      ) {
        return (
          'Accès refusé. Vérifiez votre connexion ' +
          'avec un compte client rattaché à un dépôt actif.'
        );
      }

      if (erreur.status === 400) {
        const corps: unknown = erreur.error;

        if (
          typeof corps === 'object' &&
          corps !== null
        ) {
          const details = corps as Record<string, unknown>;

          for (const champ of [
            'nom_destinataire',
            'telephone_contact',
            'commentaire_client',
            'panier',
            'quantite',
            'produit',
            'non_field_errors',
            'detail',
          ]) {
            const valeur = details[champ];

            if (
              typeof valeur === 'string' &&
              valeur.length > 0
            ) {
              return valeur;
            }

            if (Array.isArray(valeur)) {
              const messages = valeur.filter(
                (message): message is string =>
                  typeof message === 'string',
              );

              if (messages.length > 0) {
                return messages.join(' ');
              }
            }
          }
        }

        return 'Les informations ou le panier ont été refusés.';
      }
    }

    return (
      'Impossible de charger ou de valider les informations. ' +
      'Veuillez réessayer.'
    );
  }
}

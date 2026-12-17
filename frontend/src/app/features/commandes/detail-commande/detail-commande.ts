import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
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
  map,
} from 'rxjs';

import {
  Commande,
  StatutCommande,
} from '../../../core/commandes/commandes.models';
import {
  CommandesService,
} from '../../../core/commandes/commandes.service';

import { PhotoProduitCommande } from './photo-produit-commande/photo-produit-commande';
import { PaiementCommande } from './paiement-commande/paiement-commande';

@Component({
  selector: 'app-detail-commande',
  imports: [
    ReactiveFormsModule,
    PhotoProduitCommande,
    PaiementCommande,
  ],
  templateUrl: './detail-commande.html',
  styleUrl: './detail-commande.scss',
})
export class DetailCommande {
  private readonly service = inject(CommandesService);
  private readonly route = inject(ActivatedRoute);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  private commandeId: string | null = null;
  private motifConfirme = '';

  private requeteLecture?: Subscription;
  private requeteAnnulation?: Subscription;

  private readonly libelles:
    Record<StatutCommande, string> = {
    EN_ATTENTE: 'En attente',
    CONFIRMEE: 'Confirmée',
    EN_PREPARATION: 'En préparation',
    PRETE: 'Prête',
    EXPEDIEE: 'Expédiée',
    TERMINEE: 'Terminée',
    REFUSEE: 'Refusée',
    ANNULEE: 'Annulée',
  };

  readonly commande = signal<Commande | null>(null);
  readonly chargement = signal(false);
  readonly envoi = signal(false);

  readonly erreur = signal('');
  readonly information = signal('');

  readonly confirmation = signal(false);
  readonly verificationNecessaire = signal(false);

  readonly peutAnnuler = computed(
    () =>
      this.commande()?.statut === 'EN_ATTENTE' &&
      !this.chargement() &&
      !this.envoi() &&
      !this.verificationNecessaire(),
  );

  readonly formulaire = this.formBuilder.nonNullable.group({
    motif: [
      '',
      Validators.maxLength(2000),
    ],
  });

  constructor() {
    this.route.paramMap
      .pipe(
        map((parametres) => parametres.get('id')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => {
        this.changerCommande(id);
      });
  }

  actualiser(): void {
    if (
      this.commandeId === null ||
      this.chargement() ||
      this.envoi()
    ) {
      return;
    }

    const id = this.commandeId;

    this.chargement.set(true);
    this.commande.set(null);
    this.erreur.set('');
    this.information.set('');
    this.confirmation.set(false);

    this.requeteLecture = this.service
      .obtenir(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.commandeId === id) {
            this.chargement.set(false);
          }
        }),
      )
      .subscribe({
        next: (commande) => {
          if (this.commandeId !== id) {
            return;
          }

          this.commande.set(commande);
          this.verificationNecessaire.set(false);
        },
        error: (erreur: unknown) => {
          if (this.commandeId === id) {
            this.erreur.set(
              this.messageErreur(erreur),
            );
          }
        },
      });
  }

  preparerAnnulation(): void {
    if (!this.peutAnnuler()) {
      return;
    }

    this.erreur.set('');
    this.information.set('');

    const motif = this.formulaire.controls.motif.value.trim();

    this.formulaire.controls.motif.setValue(motif);

    if (this.formulaire.invalid) {
      this.formulaire.markAllAsTouched();
      return;
    }

    this.motifConfirme = motif;
    this.confirmation.set(true);
  }

  revenir(): void {
    if (!this.envoi()) {
      this.confirmation.set(false);
    }
  }

  confirmerAnnulation(): void {
    const id = this.commandeId;

    if (
      id === null ||
      !this.confirmation() ||
      !this.peutAnnuler()
    ) {
      return;
    }

    this.confirmation.set(false);
    this.envoi.set(true);
    this.erreur.set('');
    this.information.set('');

    this.requeteAnnulation = this.service
      .annuler(
        id,
        { motif: this.motifConfirme },
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.commandeId === id) {
            this.envoi.set(false);
          }
        }),
      )
      .subscribe({
        next: (commande) => {
          if (this.commandeId !== id) {
            return;
          }

          this.commande.set(commande);
          this.formulaire.reset({ motif: '' });

          this.information.set(
            commande.statut === 'ANNULEE'
              ? 'La commande a été annulée.'
              : 'Réponse du serveur reçue. Vérifiez le statut affiché.',
          );
        },
        error: (erreur: unknown) => {
          if (this.commandeId !== id) {
            return;
          }

          this.verificationNecessaire.set(true);

          this.erreur.set(
            this.messageErreur(erreur) +
            ' Actualisez le détail avant toute nouvelle tentative.',
          );
        },
      });
  }

  libelleStatut(statut: StatutCommande): string {
    return this.libelles[statut] ?? statut;
  }

  private changerCommande(id: string | null): void {
    this.requeteLecture?.unsubscribe();
    this.requeteAnnulation?.unsubscribe();

    this.commandeId = null;
    this.chargement.set(false);
    this.envoi.set(false);
    this.commande.set(null);
    this.erreur.set('');
    this.information.set('');
    this.confirmation.set(false);
    this.verificationNecessaire.set(false);
    this.formulaire.reset({ motif: '' });

    const uuidValide =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (id === null || !uuidValide.test(id)) {
      this.erreur.set(
        'L’identifiant de commande est invalide.',
      );
      return;
    }

    this.commandeId = id;
    this.actualiser();
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 404) {
        return (
          'Commande introuvable ou non accessible avec ce compte.'
        );
      }

      if (
        erreur.status === 401 ||
        erreur.status === 403
      ) {
        return (
          'Accès refusé. Vérifiez votre connexion ' +
          'et les droits de votre compte.'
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
            'statut',
            'commande',
            'motif',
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

        return 'L’opération a été refusée par le serveur.';
      }
    }

    return (
      'La réponse du serveur n’a pas pu être obtenue ' +
      'ou confirmée.'
    );
  }
}

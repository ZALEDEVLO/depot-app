import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { finalize } from 'rxjs';

import { StatutCommande } from '../../../../core/commandes/commandes.models';
import { CommandeVendeur } from '../../../../core/commandes-vendeur/commandes-vendeur.models';
import { PaiementsService } from '../../../../core/paiements/paiements.service';

const STATUTS_CONCERNES: readonly StatutCommande[] = [
  'CONFIRMEE',
  'EN_PREPARATION',
  'PRETE',
  'EXPEDIEE',
  'TERMINEE',
];

@Component({
  selector: 'app-paiement-vendeur',
  templateUrl: './paiement-vendeur.html',
  styleUrl: './paiement-vendeur.scss',
})
export class PaiementVendeur {
  private readonly service = inject(PaiementsService);
  private readonly destroyRef = inject(DestroyRef);

  private commandeCourante: string | null = null;

  readonly commande = input<CommandeVendeur | null>(null);
  readonly miseAJour = output<CommandeVendeur>();

  readonly envoi = signal(false);
  readonly confirmation = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');

  readonly resume = computed(
    () => this.commande()?.paiement ?? null,
  );

  readonly statutPaiement = computed(
    () => this.resume()?.statut ?? null,
  );

  readonly estPaye = computed(
    () => this.statutPaiement() === 'PAYE',
  );

  readonly visible = computed(() => {
    const commande = this.commande();

    return (
      commande !== null &&
      (!!commande.paiement ||
        STATUTS_CONCERNES.includes(commande.statut))
    );
  });

  readonly peutEncaisser = computed(() => {
    const commande = this.commande();

    return (
      commande !== null &&
      STATUTS_CONCERNES.includes(commande.statut) &&
      !this.estPaye() &&
      !this.envoi()
    );
  });

  readonly libelleEtat = computed(() => {
    const resume = this.resume();

    switch (resume?.statut) {
      case 'PAYE':
        return resume.origine === 'ESPECES'
          ? 'Payée en espèces'
          : 'Payée en ligne';
      case 'EN_ATTENTE':
        return 'Paiement en ligne en cours';
      case 'ECHEC':
      case 'ANNULE':
        return 'Non payée (paiement en ligne non abouti)';
      default:
        return 'Non payée';
    }
  });

  readonly montantAffiche = computed(() => {
    const montant =
      this.resume()?.montant ??
      Math.round(Number(this.commande()?.total ?? 0));

    return new Intl.NumberFormat('fr-FR').format(montant) + ' FCFA';
  });

  readonly datePaiement = computed(() => {
    const date = this.resume()?.paye_le;

    return date
      ? new Date(date).toLocaleString('fr-FR')
      : '';
  });

  constructor() {
    effect(() => {
      const identifiant = this.commande()?.id ?? null;

      if (identifiant !== this.commandeCourante) {
        this.commandeCourante = identifiant;

        untracked(() => {
          this.confirmation.set(false);
          this.envoi.set(false);
          this.erreur.set('');
          this.information.set('');
        });
      }
    });
  }

  preparer(): void {
    if (this.peutEncaisser()) {
      this.erreur.set('');
      this.information.set('');
      this.confirmation.set(true);
    }
  }

  revenir(): void {
    if (!this.envoi()) {
      this.confirmation.set(false);
    }
  }

  encaisser(): void {
    const commande = this.commande();

    if (
      commande === null ||
      !this.confirmation() ||
      !this.peutEncaisser()
    ) {
      return;
    }

    this.confirmation.set(false);
    this.envoi.set(true);
    this.erreur.set('');
    this.information.set('');

    this.service
      .encaisserEspeces(commande.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.envoi.set(false)),
      )
      .subscribe({
        next: (misAJour) => {
          this.information.set('Encaissement enregistré.');
          this.miseAJour.emit(misAJour);
        },
        error: (erreur: unknown) => {
          this.erreur.set(this.messageErreur(erreur));
        },
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 404) {
        return 'Commande introuvable ou inaccessible dans ce dépôt.';
      }

      if (erreur.status === 401 || erreur.status === 403) {
        return 'Accès refusé. Vérifiez votre connexion avec le vendeur actif du dépôt.';
      }

      if (
        erreur.status === 400 &&
        typeof erreur.error === 'object' &&
        erreur.error !== null
      ) {
        const details = erreur.error as Record<string, unknown>;

        for (const champ of [
          'paiement',
          'montant',
          'statut',
          'detail',
          'non_field_errors',
        ]) {
          const valeur = details[champ];

          if (typeof valeur === 'string' && valeur.length > 0) {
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
    }

    return (
      'La réponse du serveur n’a pas pu être obtenue. ' +
      'Actualisez le détail avant toute nouvelle tentative.'
    );
  }
}

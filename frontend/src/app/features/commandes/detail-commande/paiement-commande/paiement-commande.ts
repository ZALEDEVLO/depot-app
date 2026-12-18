import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import {
  Capacitor,
  PluginListenerHandle,
} from '@capacitor/core';

import { finalize } from 'rxjs';

import {
  Commande,
  StatutCommande,
} from '../../../../core/commandes/commandes.models';
import {
  Paiement,
  ResumePaiement,
} from '../../../../core/paiements/paiements.models';
import { PaiementsService } from '../../../../core/paiements/paiements.service';

const STATUTS_PAYABLES: readonly StatutCommande[] = [
  'CONFIRMEE',
  'EN_PREPARATION',
  'PRETE',
  'EXPEDIEE',
];

const DELAI_INTERROGATION_MS = 3000;
const TENTATIVES_MAXIMUM = 10;

@Component({
  selector: 'app-paiement-commande',
  templateUrl: './paiement-commande.html',
  styleUrl: './paiement-commande.scss',
})
export class PaiementCommande {
  private readonly service = inject(PaiementsService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly ecouteurs: PluginListenerHandle[] = [];

  private commandeCourante: string | null = null;
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private tentatives = 0;

  readonly commande = input<Commande | null>(null);

  readonly paiement = signal<Paiement | null>(null);
  readonly chargement = signal(false);
  readonly verification = signal(false);
  readonly pageOuverte = signal(false);

  readonly erreur = signal('');
  readonly information = signal('');

  readonly resume = computed<ResumePaiement | null>(
    () => this.paiement() ?? this.commande()?.paiement ?? null,
  );

  readonly statutPaiement = computed(
    () => this.resume()?.statut ?? null,
  );

  readonly estPaye = computed(
    () => this.statutPaiement() === 'PAYE',
  );

  readonly enLigneDisponible = computed(
    () => this.commande()?.paiement_en_ligne !== false,
  );

  readonly peutPayer = computed(() => {
    const commande = this.commande();

    return (
      commande !== null &&
      STATUTS_PAYABLES.includes(commande.statut) &&
      !this.estPaye() &&
      this.enLigneDisponible()
    );
  });

  readonly paiementAuRetrait = computed(() => {
    const commande = this.commande();

    return (
      commande !== null &&
      STATUTS_PAYABLES.includes(commande.statut) &&
      !this.estPaye() &&
      !this.enLigneDisponible()
    );
  });

  readonly montantAffiche = computed(() => {
    const total = Number(this.commande()?.total ?? 0);

    return (
      new Intl.NumberFormat('fr-FR').format(Math.round(total)) +
      ' FCFA'
    );
  });

  readonly datePaiement = computed(() => {
    const date = this.resume()?.paye_le;

    return date
      ? new Date(date).toLocaleString('fr-FR')
      : '';
  });

  readonly libelleBouton = computed(() => {
    const statut = this.statutPaiement();

    return statut === 'ECHEC' || statut === 'ANNULE'
      ? 'Réessayer le paiement'
      : 'Payer ' + this.montantAffiche();
  });

  constructor() {
    effect(() => {
      const identifiant = this.commande()?.id ?? null;

      if (identifiant !== this.commandeCourante) {
        this.commandeCourante = identifiant;
        untracked(() => this.reinitialiser());
      }
    });

    this.enregistrerEcouteurs();
  }

  payer(): void {
    const commande = this.commande();

    if (
      commande === null ||
      this.chargement() ||
      this.verification()
    ) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.information.set('');

    this.service
      .payer(commande.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false)),
      )
      .subscribe({
        next: (paiement) => {
          this.paiement.set(paiement);

          if (paiement.url_paiement) {
            void this.ouvrirPage(paiement.url_paiement);
          }
        },
        error: (erreur: unknown) => {
          this.erreur.set(this.messageErreur(erreur));
        },
      });
  }

  verifier(): void {
    const commande = this.commande();

    if (commande === null || this.verification()) {
      return;
    }

    this.verification.set(true);
    this.erreur.set('');
    this.information.set('');
    this.tentatives = 0;

    this.interroger(commande.id);
  }

  private reinitialiser(): void {
    if (this.minuteur !== undefined) {
      clearTimeout(this.minuteur);
    }

    this.paiement.set(null);
    this.chargement.set(false);
    this.verification.set(false);
    this.pageOuverte.set(false);
    this.erreur.set('');
    this.information.set('');
  }

  private interroger(commandeId: string): void {
    this.service
      .statut(commandeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reponse) => {
          if (this.commande()?.id !== commandeId) {
            return;
          }

          this.paiement.set(reponse.paiement);

          const statut = reponse.paiement?.statut;

          if (
            statut === 'EN_ATTENTE' &&
            this.tentatives < TENTATIVES_MAXIMUM
          ) {
            this.tentatives += 1;
            this.minuteur = setTimeout(
              () => this.interroger(commandeId),
              DELAI_INTERROGATION_MS,
            );
            return;
          }

          this.verification.set(false);

          if (statut === 'PAYE') {
            this.pageOuverte.set(false);
            this.information.set('Paiement reçu. Merci !');
          } else if (statut === 'EN_ATTENTE') {
            this.information.set(
              'Paiement en cours de confirmation. ' +
              'Ne payez pas une deuxième fois : ' +
              'vous serez prévenu par e-mail.',
            );
          } else if (statut === 'ECHEC' || statut === 'ANNULE') {
            this.pageOuverte.set(false);
            this.erreur.set(
              'Le paiement n’a pas abouti. Aucun montant n’a été enregistré.',
            );
          }
        },
        error: (erreur: unknown) => {
          this.verification.set(false);
          this.erreur.set(this.messageErreur(erreur));
        },
      });
  }

  private async ouvrirPage(url: string): Promise<void> {
    this.pageOuverte.set(true);

    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url });
      } else {
        window.open(url, '_blank', 'noopener');
      }
    } catch {
      this.erreur.set(
        'La page de paiement n’a pas pu s’ouvrir. ' +
        'Utilisez le bouton « Ouvrir la page de paiement ».',
      );
    }
  }

  private apresRetour(): void {
    if (this.pageOuverte() && !this.verification()) {
      this.verifier();
    }
  }

  private enregistrerEcouteurs(): void {
    const surVisibilite = (): void => {
      if (document.visibilityState === 'visible') {
        this.apresRetour();
      }
    };

    document.addEventListener('visibilitychange', surVisibilite);

    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', surVisibilite);

      if (this.minuteur !== undefined) {
        clearTimeout(this.minuteur);
      }

      for (const ecouteur of this.ecouteurs) {
        void ecouteur.remove();
      }
    });

    if (!Capacitor.isNativePlatform()) {
      return;
    }

    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        this.apresRetour();
      }
    }).then((ecouteur) => this.ecouteurs.push(ecouteur));

    void Browser.addListener('browserFinished', () => {
      this.apresRetour();
    }).then((ecouteur) => this.ecouteurs.push(ecouteur));
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 404) {
        return 'Commande introuvable ou non accessible avec ce compte.';
      }

      if (erreur.status === 401 || erreur.status === 403) {
        return 'Accès refusé. Vérifiez votre connexion.';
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
      'Le service de paiement est momentanément indisponible. ' +
      'Réessayez plus tard.'
    );
  }
}

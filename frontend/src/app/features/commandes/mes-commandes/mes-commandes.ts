import {
  HttpErrorResponse,
} from '@angular/common/http';
import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  ModeReceptionCommande,
  PageCommandes,
  StatutCommande,
} from '../../../core/commandes/commandes.models';
import {
  CommandesService,
} from '../../../core/commandes/commandes.service';

@Component({
  selector: 'app-mes-commandes',
  imports: [
    RouterLink,
  ],
  templateUrl: './mes-commandes.html',
  styleUrl: './mes-commandes.scss',
})
export class MesCommandes {
  private readonly service = inject(CommandesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly libellesStatuts:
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

  readonly page = signal<PageCommandes | null>(null);
  readonly pageCourante = signal(1);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  constructor() {
    this.chargerPage(1);
  }

  actualiser(): void {
    this.chargerPage(1);
  }

  reessayer(): void {
    this.chargerPage(this.pageCourante());
  }

  suivante(): void {
    if (
      !this.chargement() &&
      this.page()?.next
    ) {
      this.chargerPage(
        this.pageCourante() + 1,
      );
    }
  }

  precedente(): void {
    if (
      !this.chargement() &&
      this.page()?.previous &&
      this.pageCourante() > 1
    ) {
      this.chargerPage(
        this.pageCourante() - 1,
      );
    }
  }

  libelleStatut(statut: StatutCommande): string {
    return this.libellesStatuts[statut] ?? statut;
  }

  libelleReception(mode: ModeReceptionCommande): string {
    if (mode === 'RETRAIT_DEPOT') {
      return 'Retrait au dépôt';
    }

    if (mode === 'LIVRAISON') {
      return 'Livraison';
    }

    return mode;
  }

  private chargerPage(numeroPage: number): void {
    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.page.set(null);
    this.pageCourante.set(numeroPage);

    this.service
      .lister({
        page: numeroPage,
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
            this.messageErreur(erreur),
          );
        },
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) {
        return (
          'Impossible de joindre le serveur. ' +
          'Vérifiez votre connexion puis réessayez.'
        );
      }

      if (
        erreur.status === 401 ||
        erreur.status === 403
      ) {
        return (
          'Accès aux commandes refusé. ' +
          'Vérifiez votre connexion avec un compte client ' +
          'rattaché à un dépôt actif.'
        );
      }

      if (erreur.status === 404) {
        return (
          'Cette page de commandes n’est plus disponible. ' +
          'Actualisez la liste pour revenir à la première page.'
        );
      }
    }

    return (
      'Impossible de charger vos commandes. ' +
      'Veuillez réessayer.'
    );
  }
}

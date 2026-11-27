import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  StatutCommande,
} from '../../../core/commandes/commandes.models';
import {
  PageCommandesVendeur,
} from '../../../core/commandes-vendeur/commandes-vendeur.models';
import {
  CommandesVendeurService,
} from '../../../core/commandes-vendeur/commandes-vendeur.service';

@Component({
  selector: 'app-commandes-recues',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './commandes-recues.html',
  styleUrl: './commandes-recues.scss',
})
export class CommandesRecues {
  private readonly service = inject(CommandesVendeurService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly statuts: readonly {
    valeur: StatutCommande;
    libelle: string;
  }[] = [
    { valeur: 'EN_ATTENTE', libelle: 'En attente' },
    { valeur: 'CONFIRMEE', libelle: 'Confirmée' },
    { valeur: 'EN_PREPARATION', libelle: 'En préparation' },
    { valeur: 'PRETE', libelle: 'Prête' },
    { valeur: 'EXPEDIEE', libelle: 'Expédiée' },
    { valeur: 'TERMINEE', libelle: 'Terminée' },
    { valeur: 'REFUSEE', libelle: 'Refusée' },
    { valeur: 'ANNULEE', libelle: 'Annulée' },
  ];

  readonly filtre = new FormControl<StatutCommande | ''>(
    '',
    { nonNullable: true },
  );

  readonly statutApplique = signal<StatutCommande | ''>('');
  readonly page = signal<PageCommandesVendeur | null>(null);
  readonly pageCourante = signal(1);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  constructor() {
    const statut = this.route?.snapshot.queryParamMap.get('statut');
    const choix = this.statuts.find(option => option.valeur === statut);
    if (choix) {
      this.filtre.setValue(choix.valeur);
      this.statutApplique.set(choix.valeur);
    }
    this.chargerPage(1);
  }

  appliquerFiltre(): void {
    if (this.chargement()) {
      return;
    }

    this.statutApplique.set(this.filtre.value);
    this.chargerPage(1);
  }

  actualiser(): void {
    this.chargerPage(1);
  }

  reessayer(): void {
    this.chargerPage(this.pageCourante());
  }

  suivante(): void {
    if (this.page()?.next) {
      this.chargerPage(this.pageCourante() + 1);
    }
  }

  precedente(): void {
    if (
      this.page()?.previous &&
      this.pageCourante() > 1
    ) {
      this.chargerPage(this.pageCourante() - 1);
    }
  }

  libelleStatut(statut: StatutCommande): string {
    return this.statuts.find(
      (option) => option.valeur === statut,
    )?.libelle ?? statut;
  }

  montant(valeur: string): string {
    const [entier, decimales = ''] = valeur.split('.');
    const groupe = entier.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    const utiles = decimales.replace(/0+$/, '');
    return utiles === '' ? groupe : `${groupe},${utiles}`;
  }

  private chargerPage(numero: number): void {
    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.page.set(null);
    this.pageCourante.set(numero);

    const statut = this.statutApplique();

    this.service
      .lister({
        page: numero,
        page_size: 10,
        ...(statut === '' ? {} : { statut }),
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
          this.erreur.set(this.messageErreur(erreur));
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
          'Accès refusé. Connectez-vous avec le compte ' +
          'vendeur actif du dépôt.'
        );
      }

      if (erreur.status === 404) {
        return (
          'Cette page n’est plus disponible. ' +
          'Actualisez la liste pour revenir à la première page.'
        );
      }

      if (erreur.status === 400) {
        return (
          'Le filtre demandé a été refusé par le serveur.'
        );
      }
    }

    return (
      'Impossible de charger les commandes reçues. ' +
      'Veuillez réessayer.'
    );
  }
}

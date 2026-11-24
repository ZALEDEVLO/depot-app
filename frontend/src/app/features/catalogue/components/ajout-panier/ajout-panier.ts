import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  Input,
  OnChanges,
  SimpleChanges,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';

import {
  Subscription,
  finalize,
} from 'rxjs';

import { Produit } from '../../../../core/catalogue/catalogue.models';
import { Panier } from '../../../../core/panier/panier.models';
import { PanierService } from '../../../../core/panier/panier.service';

@Component({
  selector: 'app-ajout-panier',
  imports: [ReactiveFormsModule],
  templateUrl: './ajout-panier.html',
  styleUrl: './ajout-panier.scss',
})
export class AjoutPanier implements OnChanges {
  private readonly service = inject(PanierService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  private requeteAjout?: Subscription;

  @Input({ required: true })
  produit!: Produit;

  @Input()
  compact = false;

  readonly panierMisAJour = output<Panier>();

  readonly enCours = signal(false);
  readonly erreur = signal('');
  readonly confirmation = signal('');

  readonly formulaire = this.formBuilder.nonNullable.group({
    quantite: '',
  });

  ngOnChanges(changements: SimpleChanges): void {
    const changement = changements['produit'];

    if (!changement) {
      return;
    }

    const precedent =
      changement.previousValue as Produit | undefined;

    if (
      changement.firstChange ||
      precedent?.id !== this.produit.id
    ) {
      this.requeteAjout?.unsubscribe();

      this.formulaire.reset({
        quantite: '1',
      });

      this.erreur.set('');
      this.confirmation.set('');
    }
  }

  disponible(): boolean {
    return Number(this.produit.stock) > 0;
  }

  ajouter(): void {
    if (this.enCours()) {
      return;
    }

    this.erreur.set('');
    this.confirmation.set('');

    if (!this.disponible()) {
      this.erreur.set(
        'Ce produit est actuellement en rupture de stock.',
      );
      return;
    }

    const valeur = this.compact
      ? '1'
      : this.formulaire.controls.quantite.value;
    const quantite = valeur.trim().replace(',', '.');

    const formatValide =
      /^\d{1,9}(?:\.\d{1,3})?$/.test(quantite);

    if (!formatValide || !(Number(quantite) === 0.5 || (Number.isInteger(Number(quantite)) && Number(quantite) >= 1))) {
      this.erreur.set(
        'Quantités autorisées : 0,5 ou un nombre entier ' +
        'à partir de 1 (1, 2, 3…).',
      );
      return;
    }

    this.formulaire.controls.quantite.setValue(quantite);
    this.enCours.set(true);

    this.requeteAjout = this.service
      .ajouterProduit({
        produit_id: this.produit.id,
        quantite,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.enCours.set(false);
        }),
      )
      .subscribe({
        next: (panier) => {
          this.confirmation.set(
            'Produit ajouté au panier. ' +
            `Total du panier : ${panier.total}.`,
          );

          this.panierMisAJour.emit(panier);
        },
        error: (erreur: unknown) => {
          this.erreur.set(
            this.messageErreur(erreur),
          );
        },
      });
  }

  private messageErreur(erreur: unknown): string {
    if (!(erreur instanceof HttpErrorResponse)) {
      return 'Impossible de confirmer l’ajout au panier.';
    }

    if (erreur.status === 0) {
      return (
        'La réponse du serveur n’a pas été reçue. ' +
        'L’ajout peut avoir été effectué : vérifiez le panier ' +
        'avant de réessayer.'
      );
    }

    if (
      erreur.status === 401 ||
      erreur.status === 403
    ) {
      return (
        'Ajout refusé. Vérifiez votre connexion avec un compte ' +
        'client rattaché à un dépôt actif.'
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
    }

    return (
      'L’ajout au panier n’a pas pu être confirmé. ' +
      'Vérifiez le panier avant de réessayer.'
    );
  }
}

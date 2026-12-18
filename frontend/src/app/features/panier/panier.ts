import { DOCUMENT } from '@angular/common';
import { Produit } from '../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../core/catalogue/catalogue.service';
import { API_BASE_URL } from '../../core/config/api.config';
import { ArticlePanier } from '../../core/panier/panier.models';
import { VisuelCatalogue, cleImageCatalogue, selectionnerImageCatalogue } from '../catalogue/catalogue.images';
import { milliemesPanier, quantiteAvecPas } from './panier.quantites';
import { formaterPrix } from '../catalogue/catalogue.format';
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
  FormControl,
  FormRecord,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  Observable,
  finalize,
} from 'rxjs';

import {
  Panier as ModelePanier,
} from '../../core/panier/panier.models';
import { PanierService } from '../../core/panier/panier.service';

@Component({
  selector: 'app-panier',
  imports: [
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './panier.html',
  styleUrl: './panier.scss',
})
export class Panier {
  private readonly service = inject(PanierService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly catalogueVisuel = inject(CatalogueService);
  private readonly baseApiVisuelle = inject(API_BASE_URL);
  private readonly documentVisuel = inject(DOCUMENT);
  private readonly detailsProduits = signal<Readonly<Record<string, Produit | null>>>({});
  private readonly imagesEnEchec = signal<ReadonlySet<string>>(new Set<string>());


  readonly panier = signal<ModelePanier | null>(null);

  readonly chargement = signal(false);
  readonly modificationEnCours = signal(false);

  readonly erreur = signal('');
  readonly information = signal('');

  readonly confirmationVidage = signal(false);
  readonly actualisationNecessaire = signal(false);

  readonly occupe = computed(
    () =>
      this.chargement() ||
      this.modificationEnCours(),
  );

  readonly quantites =
    new FormRecord<FormControl<string>>({});

  constructor() {
    this.actualiser();
  }

  private readonly formatSousTotal = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  afficherSousTotal(total: string): string {
    const montant = Number(total);
    return total.trim() !== '' && Number.isFinite(montant)
      ? this.formatSousTotal.format(montant)
      : total;
  }

  montant(valeur: string): string {
    return formaterPrix(valeur);
  }

  private formaterQuantite(valeur: string): string {
    const nombre = Number(valeur);
    if (!Number.isFinite(nombre)) {
      return valeur;
    }
    return Number.isInteger(nombre) ? String(nombre) : String(nombre).replace('.', ',');
  }

  controleQuantite(ligneId: string): FormControl<string> {
    const controle = this.quantites.controls[ligneId];

    if (!controle) {
      throw new Error(
        'Champ de quantité introuvable.',
      );
    }

    return controle;
  }

  actualiser(): void {
    if (this.occupe()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.information.set('');
    this.confirmationVidage.set(false);

    this.service
      .consulter()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
        }),
      )
      .subscribe({
        next: (panier) => {
          this.recevoirPanier(panier);
        },
        error: (erreur: unknown) => {
          this.actualisationNecessaire.set(true);
          this.erreur.set(
            this.messageErreur(erreur),
          );
        },
      });
  }

  modifier(ligneId: string): void {
    if (!this.modificationAutorisee()) {
      return;
    }

    const controle = this.controleQuantite(ligneId);

    const quantite = controle.value
      .trim()
      .replace(',', '.');

    if (
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(quantite) ||
      !(Number(quantite) === 0.5 || (Number.isInteger(Number(quantite)) && Number(quantite) >= 1))
    ) {
      this.information.set('');
      this.erreur.set(
        'Quantités autorisées : 0,5 ou un nombre entier ' +
        'à partir de 1 (1, 2, 3…).',
      );
      return;
    }

    controle.setValue(quantite);

    this.executerModification(
      this.service.modifierQuantite(
        ligneId,
        { quantite },
      ),
      'Quantité mise à jour.',
    );
  }

  retirer(ligneId: string): void {
    if (!this.modificationAutorisee()) {
      return;
    }

    this.executerModification(
      this.service.retirerLigne(ligneId),
      'Produit retiré du panier.',
    );
  }

  demanderVidage(): void {
    if (
      !this.modificationAutorisee() ||
      !this.panier()?.articles.length
    ) {
      return;
    }

    this.confirmationVidage.set(true);
  }

  annulerVidage(): void {
    this.confirmationVidage.set(false);
  }

  confirmerVidage(): void {
    if (
      !this.confirmationVidage() ||
      !this.modificationAutorisee()
    ) {
      return;
    }

    this.executerModification(
      this.service.vider(),
      'Le panier a été vidé.',
    );
  }

  visuelArticle(article: ArticlePanier): VisuelCatalogue | null {
    const produit = this.detailsProduits()[article.produit_id];
    return produit ? selectionnerImageCatalogue(produit, this.baseApiVisuelle, this.documentVisuel.baseURI, this.imagesEnEchec(), 'miniature') : null;
  }

  imageIndisponible(produitId: string, url: string): void {
    const cle = cleImageCatalogue(produitId, url);
    if (!this.imagesEnEchec().has(cle)) this.imagesEnEchec.update((courantes) => new Set([...courantes, cle]));
  }

  peutAjuster(article: ArticlePanier, sens: -1 | 1): boolean {
    if (!this.modificationAutorisee()) return false;
    const produit = this.detailsProduits()[article.produit_id];
    return !!produit && quantiteAvecPas(this.controleQuantite(article.ligne_id).value, produit.pas_quantite, produit.quantite_minimale, sens) !== null;
  }

  ajuster(article: ArticlePanier, sens: -1 | 1): void {
    if (!this.peutAjuster(article, sens)) return;
    const produit = this.detailsProduits()[article.produit_id]!;
    const valeur = quantiteAvecPas(this.controleQuantite(article.ligne_id).value, produit.pas_quantite, produit.quantite_minimale, sens);
    if (valeur === null) return;
    this.controleQuantite(article.ligne_id).setValue(this.formaterQuantite(valeur));
    this.modifier(article.ligne_id);
  }

  appliquerSaisie(article: ArticlePanier): void {
    if (!this.modificationAutorisee()) return;
    const saisie = milliemesPanier(this.controleQuantite(article.ligne_id).value);
    if (saisie !== null && saisie === milliemesPanier(article.quantite)) return;
    this.modifier(article.ligne_id);
  }

  private chargerDetailsVisuels(panier: ModelePanier): void {
    for (const article of panier.articles) {
      const id = article.produit_id;
      if (Object.prototype.hasOwnProperty.call(this.detailsProduits(), id)) continue;
      this.detailsProduits.update((courants) => ({ ...courants, [id]: null }));
      this.catalogueVisuel.obtenirProduit(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (produit) => this.detailsProduits.update((courants) => ({ ...courants, [id]: produit.id === id ? produit : null })),
        error: () => { /* Une photo indisponible ne bloque pas le panier. */ },
      });
    }
  }

  private modificationAutorisee(): boolean {
    return (
      !this.occupe() &&
      !this.actualisationNecessaire() &&
      this.panier() !== null
    );
  }

  private executerModification(
    operation: Observable<ModelePanier>,
    message: string,
  ): void {
    this.modificationEnCours.set(true);
    this.erreur.set('');
    this.information.set('');
    this.confirmationVidage.set(false);

    operation
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.modificationEnCours.set(false);
        }),
      )
      .subscribe({
        next: (panier) => {
          this.recevoirPanier(panier);
          this.information.set(message);
        },
        error: (erreur: unknown) => {
          if (
            !(erreur instanceof HttpErrorResponse) ||
            erreur.status === 0 ||
            erreur.status === 404 ||
            erreur.status >= 500
          ) {
            this.actualisationNecessaire.set(true);
          }

          this.erreur.set(
            this.messageErreur(erreur),
          );
        },
      });
  }

  private recevoirPanier(panier: ModelePanier): void {
    for (const cle of Object.keys(this.quantites.controls)) {
      this.quantites.removeControl(cle);
    }

    for (const article of panier.articles) {
      this.quantites.addControl(
        article.ligne_id,
        new FormControl(
          this.formaterQuantite(article.quantite),
          { nonNullable: true },
        ),
      );
    }

    this.panier.set(panier);
    this.chargerDetailsVisuels(panier);
    this.actualisationNecessaire.set(false);
  }

  private messageErreur(erreur: unknown): string {
    if (!(erreur instanceof HttpErrorResponse)) {
      return (
        'L’opération n’a pas pu être confirmée. ' +
        'Actualisez le panier avant de poursuivre.'
      );
    }

    if (
      erreur.status === 401 ||
      erreur.status === 403
    ) {
      return (
        'Accès au panier refusé. Vérifiez votre connexion ' +
        'avec un compte client rattaché à un dépôt actif.'
      );
    }

    if (erreur.status === 404) {
      return (
        'Une ligne du panier n’est plus disponible. ' +
        'Actualisez le panier.'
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
          'panier',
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

      return 'La modification a été refusée par le serveur.';
    }

    return (
      'La réponse du serveur n’a pas pu être obtenue ' +
      'ou confirmée. Actualisez le panier avant de poursuivre.'
    );
  }
}

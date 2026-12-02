import { HttpErrorResponse } from '@angular/common/http';
import {
  Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Subscription, finalize } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { Categorie, Produit } from '../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../core/catalogue/catalogue.service';
import { BarreRechercheIcone } from './components/barre-recherche-icone/barre-recherche-icone';
import { BoutonPanier } from './components/bouton-panier/bouton-panier';
import { CarteProduit } from './components/carte-produit/carte-produit';
import { VisuelCatalogue } from './catalogue.images';
import { VisuelsProduit } from './visuels-produit.service';

@Component({
  selector: 'app-catalogue',
  imports: [RouterLink, BarreRechercheIcone, BoutonPanier, CarteProduit],
  templateUrl: './catalogue.html',
  styleUrl: './catalogue.scss',
})
export class Catalogue {
  private readonly service = inject(CatalogueService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly visuels = inject(VisuelsProduit);

  private requeteProduits?: Subscription;
  private minuteur?: ReturnType<typeof setInterval>;
  private recherche = '';

  readonly produits = signal<readonly Produit[]>([]);
  readonly produitsBandeau = signal<readonly Produit[]>([]);
  readonly categories = signal<readonly Categorie[]>([]);
  readonly total = signal(0);
  readonly pageCourante = signal(0);
  readonly autresProduits = signal(false);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly erreurCategories = signal('');
  readonly rechercheActive = signal(false);
  readonly indexBandeau = signal(0);

  readonly piste = viewChild<ElementRef<HTMLElement>>('piste');

  readonly messageBienvenue = computed(() => {
    const nom = this.auth.utilisateur()?.nom?.trim();
    return nom ? `Bienvenue, ${nom}` : 'Bienvenue';
  });

  constructor() {
    this.chargerCategories();
    this.chargerProduits(1);
    effect(() => {
      const nombre = this.produitsBandeau().length;
      untracked(() => this.demarrerBandeau(nombre));
    });
    this.destroyRef.onDestroy(() => this.arreterBandeau());
  }

  rechercher(texte: string): void {
    this.recherche = texte.trim();
    this.rechercheActive.set(this.recherche !== '');
    this.chargerProduits(1);
  }

  chargerPlus(): void {
    if (!this.chargement() && this.autresProduits()) {
      this.chargerProduits(this.pageCourante() + 1);
    }
  }

  reessayer(): void {
    this.chargerProduits(this.pageCourante() + 1);
  }

  surDefilement(): void {
    const piste = this.piste()?.nativeElement;
    if (!piste || piste.clientWidth === 0) return;
    this.indexBandeau.set(Math.round(piste.scrollLeft / piste.clientWidth));
  }

  aller(index: number): void {
    const piste = this.piste()?.nativeElement;
    if (!piste) return;
    this.indexBandeau.set(index);
    if (typeof piste.scrollTo === 'function') {
      piste.scrollTo({ left: index * piste.clientWidth, behavior: 'smooth' });
    }
  }

  arreterBandeau(): void {
    if (this.minuteur !== undefined) {
      clearInterval(this.minuteur);
      this.minuteur = undefined;
    }
  }

  reprendreBandeau(): void {
    this.demarrerBandeau(this.produitsBandeau().length);
  }

  visuelCategorie(categorie: Categorie): VisuelCatalogue | null {
    const propre = this.visuels.categorie(categorie);
    if (propre) return propre;
    for (const produit of this.produits()) {
      if (produit.categorie.id === categorie.id) {
        const visuel = this.visuels.produit(produit);
        if (visuel) return visuel;
      }
    }
    return null;
  }

  signalerErreurCategorie(categorie: Categorie, url: string): void {
    this.visuels.signalerErreur('categorie-' + categorie.id, url);
    for (const produit of this.produits()) {
      if (produit.categorie.id === categorie.id) {
        this.visuels.signalerErreur(produit.id, url);
      }
    }
  }

  private demarrerBandeau(nombre: number): void {
    this.arreterBandeau();
    if (nombre < 2) return;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.minuteur = setInterval(() => {
      this.aller((this.indexBandeau() + 1) % this.produitsBandeau().length);
    }, 4500);
  }

  private chargerCategories(): void {
    this.service
      .listerCategories({ page: 1, page_size: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reponse) => this.categories.set(reponse.results),
        error: () => this.erreurCategories.set('Impossible de charger les cat\u00e9gories.'),
      });
  }

  private chargerProduits(numero: number): void {
    this.requeteProduits?.unsubscribe();
    this.chargement.set(true);
    this.erreur.set('');
    if (numero === 1) {
      this.produits.set([]);
      this.pageCourante.set(0);
    }
    this.requeteProduits = this.service
      .listerProduits({ search: this.recherche, page: numero, page_size: 20 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false)),
      )
      .subscribe({
        next: (reponse) => {
          this.total.set(reponse.count);
          this.pageCourante.set(numero);
          this.autresProduits.set(reponse.next !== null);
          this.produits.update((actuels) =>
            numero === 1 ? [...reponse.results] : [...actuels, ...reponse.results],
          );
          if (numero === 1 && this.recherche === '') {
            this.produitsBandeau.set(
              reponse.results.filter((p) => Number(p.stock) > 0).slice(0, 5),
            );
          }
        },
        error: (erreur: unknown) => this.erreur.set(this.messageErreur(erreur)),
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) return 'Impossible de joindre le serveur.';
      if (erreur.status === 401 || erreur.status === 403) {
        return 'Acc\u00e8s au catalogue refus\u00e9. V\u00e9rifiez votre connexion avec un compte client rattach\u00e9 \u00e0 un d\u00e9p\u00f4t actif.';
      }
    }
    return 'Impossible de charger les produits. Veuillez r\u00e9essayer.';
  }
}

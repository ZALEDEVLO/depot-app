import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { Subscription, finalize } from 'rxjs';

import { Produit } from '../../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../../core/catalogue/catalogue.service';
import { BarreRechercheIcone } from '../components/barre-recherche-icone/barre-recherche-icone';
import { BoutonPanier } from '../components/bouton-panier/bouton-panier';
import { CarteProduit } from '../components/carte-produit/carte-produit';

@Component({
  selector: 'app-categorie-catalogue',
  imports: [BarreRechercheIcone, BoutonPanier, CarteProduit],
  template: `
    <section class="page" aria-labelledby="titre-categorie">
      <header class="entete">
        <div class="ligne-titre">
          <div class="titres">
            <h2 id="titre-categorie">{{ titre() }}</h2>
            @if (total() > 0) {
              <p class="sous-titre">{{ libelleTotal() }}</p>
            }
          </div>
          <app-bouton-panier />
        </div>
        <app-barre-recherche-icone invite="Rechercher dans cette cat&eacute;gorie" (recherche)="rechercher($event)" />
      </header>

      <div [attr.aria-busy]="chargement()">
        @if (erreur()) {
          <div class="message erreur">
            <p role="alert">{{ erreur() }}</p>
            <button type="button" (click)="reessayer()">R&eacute;essayer</button>
          </div>
        }

        @if (produits().length > 0) {
          <div class="grille">
            @for (produit of produits(); track produit.id) {
              <app-carte-produit [produit]="produit" />
            }
          </div>
          @if (autres()) {
            <button class="secondaire" type="button" (click)="chargerPlus()" [disabled]="chargement()">Voir plus de produits</button>
          }
        } @else if (chargement()) {
          <p role="status">Chargement des produits...</p>
        } @else if (!erreur()) {
          <div class="message vide">
            <h3>Aucun produit &agrave; afficher</h3>
            <p>Aucun produit disponible dans cette cat&eacute;gorie pour le moment.</p>
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    :host{display:block;min-width:0;max-width:32rem;margin:0 auto;color:var(--mobile-text,#17392d);--accent:var(--mobile-primary,#145e48)}
    *,*::before,*::after{box-sizing:border-box}
    .entete{margin:0 0 1rem}
    .ligne-titre{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin:0 0 .3rem}
    .titres{min-width:0}
    h2{margin:0;font-size:1.4rem;font-weight:800;letter-spacing:-.02em;line-height:1.2;overflow-wrap:anywhere}
    .sous-titre{margin:.15rem 0 0;color:var(--mobile-muted,#526e5f);font-size:.82rem}
    .grille{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem;align-items:stretch}
    .message{padding:1rem;border-radius:.75rem;font-size:.85rem;line-height:1.5;overflow-wrap:anywhere}
    .erreur{background:#fff0f0;color:#8a1a1a}
    .vide{background:#fff;border:1px solid var(--mobile-border,#dce5df);text-align:center}
    .vide h3{margin:0 0 .4rem;font-size:1rem}
    .vide p{margin:0}
    .secondaire{display:block;width:100%;min-height:2.6rem;margin-top:1rem;padding:.45rem 1rem;border:1.5px solid var(--accent);border-radius:999px;background:#fff;color:var(--accent);font:inherit;font-weight:700;cursor:pointer}
    .secondaire:disabled{opacity:.45;cursor:not-allowed}
    button:focus-visible{outline:3px solid #1675c5;outline-offset:3px}
  `,
})
export class CategorieCatalogue {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CatalogueService);
  private readonly destroyRef = inject(DestroyRef);

  private requete?: Subscription;
  private categorieId = '';
  private recherche = '';

  readonly produits = signal<readonly Produit[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly autres = signal(false);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly nomCategorie = signal('');

  readonly titre = computed(() => this.nomCategorie() || 'Cat\u00e9gorie');
  readonly libelleTotal = computed(() => {
    const n = this.total();
    return n === 1 ? '1 produit' : `${n} produits`;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((parametres) => {
      this.categorieId = parametres.get('id') ?? '';
      this.recherche = '';
      this.nomCategorie.set('');
      this.chargerNom();
      this.charger(1);
    });
  }

  rechercher(texte: string): void {
    this.recherche = texte.trim();
    this.charger(1);
  }

  chargerPlus(): void {
    if (!this.chargement() && this.autres()) {
      this.charger(this.page() + 1);
    }
  }

  reessayer(): void {
    this.charger(this.page() + 1);
  }

  private chargerNom(): void {
    this.service
      .listerCategories({ page: 1, page_size: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reponse) => {
          const trouvee = reponse.results.find((c) => c.id === this.categorieId);
          if (trouvee) {
            this.nomCategorie.set(trouvee.nom);
          }
        },
        error: () => undefined,
      });
  }

  private charger(numero: number): void {
    this.requete?.unsubscribe();
    this.chargement.set(true);
    this.erreur.set('');
    if (numero === 1) {
      this.produits.set([]);
      this.page.set(0);
    }
    this.requete = this.service
      .listerProduits({ categorie: this.categorieId, search: this.recherche, page: numero, page_size: 20 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false)),
      )
      .subscribe({
        next: (reponse) => {
          this.total.set(reponse.count);
          this.page.set(numero);
          this.autres.set(reponse.next !== null);
          this.produits.update((actuels) =>
            numero === 1 ? [...reponse.results] : [...actuels, ...reponse.results],
          );
          if (!this.nomCategorie() && reponse.results.length > 0) {
            this.nomCategorie.set(reponse.results[0].categorie.nom);
          }
        },
        error: (erreur: unknown) => this.erreur.set(this.messageErreur(erreur)),
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) return 'Impossible de joindre le serveur.';
      if (erreur.status === 404) return 'Cette cat\u00e9gorie n\u2019est plus disponible.';
    }
    return 'Impossible de charger les produits. Veuillez r\u00e9essayer.';
  }
}

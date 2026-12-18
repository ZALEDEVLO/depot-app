import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Subscription } from 'rxjs';

import { Produit } from '../../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../../core/catalogue/catalogue.service';
import { CompteurPanierService } from '../../../core/panier/compteur-panier.service';
import { formaterPrix } from '../catalogue.format';
import { AjoutPanier } from '../components/ajout-panier/ajout-panier';
import { BoutonPanier } from '../components/bouton-panier/bouton-panier';
import { CarteProduit } from '../components/carte-produit/carte-produit';
import { VisuelsProduit } from '../visuels-produit.service';

@Component({
  selector: 'app-detail-produit',
  imports: [RouterLink, AjoutPanier, BoutonPanier, CarteProduit],
  template: `
    <section class="page" aria-labelledby="titre-detail">
      <header class="entete">
        <h2 id="titre-detail">D&eacute;tail du produit</h2>
        <app-bouton-panier />
      </header>

      @if (chargement()) {
        <p role="status">Chargement du produit...</p>
      } @else if (erreur()) {
        <div class="message erreur">
          <p role="alert">{{ erreur() }}</p>
          <a routerLink="/catalogue">Retour &agrave; l&rsquo;accueil</a>
        </div>
      } @else if (produit(); as p) {
        <div class="pastilles">
          <span class="pastille stock" [class.rupture-pastille]="!disponible()">{{ disponible() ? 'En stock' : 'Rupture de stock' }}</span>
          @if (promoActive()) {
            <span class="pastille promo">PROMO -{{ pourcentage() }}%</span>
          }
        </div>
        <div class="galerie">
          @if (galerie().length > 0) {
            <div class="piste" #piste (scroll)="surDefilement()">
              @for (visuel of galerie(); track visuel.url) {
                <div class="vue">
                  <img [src]="visuel.url" [alt]="visuel.alternatif" decoding="async" (error)="visuels.signalerErreur(p.id, visuel.url)" />
                </div>
              }
            </div>
            @if (galerie().length > 1) {
              <div class="points" role="group" aria-label="Photos du produit">
                @for (visuel of galerie(); track visuel.url; let i = $index) {
                  <button type="button" [class.actif]="i === index()" [attr.aria-label]="'Afficher la photo ' + (i + 1)"
                    [attr.aria-current]="i === index() ? 'true' : null" (click)="aller(i)"></button>
                }
              </div>
            }
          } @else {
            <div class="sans-photo" role="img" [attr.aria-label]="'Photo indisponible pour ' + p.nom">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9" /></svg>
            </div>
          }
        </div>

        <div class="infos">
          <h3 class="nom">{{ p.nom }}</h3>
          <p class="etiquette">{{ p.unite_vente }}</p>
          <p class="prix"><span class="masque">Prix : </span>@if (promoActive()) { <s class="prix-barre">{{ prix() }}</s> <span class="prix-promo">{{ prixPromo() }}</span> } @else { {{ prix() }} }</p>
          @if (p.description) {
            <p class="description">{{ p.description }}</p>
          }
          @if (!disponible()) {
            <p class="rupture">Rupture de stock</p>
          }
        </div>

        <app-ajout-panier [produit]="p" [detail]="true" (panierMisAJour)="compteur.appliquer($event)" />

        @if (similaires().length > 0) {
          <section class="similaires" aria-labelledby="titre-similaires">
            <h3 id="titre-similaires">Autres produits de la m&ecirc;me cat&eacute;gorie</h3>
            <div class="grille">
              @for (autre of similaires(); track autre.id) {
                <app-carte-produit [produit]="autre" />
              }
            </div>
          </section>
        }
      }
    </section>
  `,
  styles: `
    :host{display:block;min-width:0;max-width:32rem;margin:0 auto;color:var(--mobile-text,#17392d);--accent:var(--mobile-primary,#145e48)}
    *,*::before,*::after{box-sizing:border-box}
    .entete{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin:0 0 1rem}
    h2{margin:0;font-size:1.25rem;font-weight:800;letter-spacing:-.02em}
    .galerie{margin:0 0 1rem}
    .piste{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:1.1rem;background:#f3f5f4;border:1px solid var(--mobile-border,#dce7df)}
    .piste::-webkit-scrollbar{display:none}
    .vue{flex:0 0 100%;scroll-snap-align:start;height:16rem;isolation:isolate;background:#f3f5f4}
    .vue img{display:block;box-sizing:border-box;width:100%;height:100%;padding:.5rem;object-fit:contain;mix-blend-mode:multiply}
    .sans-photo{display:grid;place-items:center;height:12rem;border-radius:1.1rem;background:#f4f7f4;color:#71877a}
    .sans-photo svg{width:3rem;height:3rem;fill:none;stroke:currentColor;stroke-width:1.5}
    .points{display:flex;justify-content:center;gap:.4rem;margin-top:.55rem}
    .points button{position:relative;width:.5rem;height:.5rem;min-height:0;padding:0;border:0;border-radius:999px;background:#c5d5cb;cursor:pointer}
    .points button::before{content:'';position:absolute;inset:-.6rem -.25rem}
    .points button.actif{width:1.4rem;background:var(--accent)}
    .infos{margin:0 0 1rem}
    .nom{margin:0 0 .4rem;font-size:1.3rem;font-weight:800;line-height:1.25;overflow-wrap:anywhere}
    .etiquette{display:inline-block;margin:0 0 .5rem;padding:.2rem .7rem;border-radius:999px;background:#e8f1eb;color:var(--accent);font-size:.78rem;font-weight:700}
    .prix{margin:0 0 .6rem;color:var(--accent);font-size:1.5rem;font-weight:800}
    .description{margin:0;color:var(--mobile-muted,#526e5f);font-size:.9rem;line-height:1.5;overflow-wrap:anywhere}
    .rupture{margin:.6rem 0 0;color:#8a1a1a;font-weight:700}
    .similaires{margin:1.5rem 0 0}
    .similaires h3{margin:0 0 .65rem;font-size:1.05rem;font-weight:800}
    .grille{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem;align-items:stretch}
    .message{padding:1rem;border-radius:.75rem;font-size:.85rem;line-height:1.5}
    .erreur{background:#fff0f0;color:#8a1a1a}
    .masque{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    a:focus-visible,button:focus-visible{outline:3px solid #1675c5;outline-offset:3px}
    .galerie{position:relative}
    .badge-promo{position:absolute;top:.7rem;left:.7rem;z-index:1;padding:.2rem .7rem;border-radius:999px;background:#c53030;color:#fff;font-size:.8rem;font-weight:800}
    .prix-barre{margin-right:.4rem;color:#71877a;font-size:1rem;font-weight:500;text-decoration:line-through}
    .prix-promo{color:#c53030}
    .pastilles{display:flex;flex-wrap:wrap;gap:.5rem;margin:0 0 .75rem}
    .pastille{display:inline-block;padding:.3rem .9rem;border-radius:999px;color:#fff;font-size:.85rem;font-weight:800}
    .pastille.stock{background:#1f7a3a}
    .pastille.rupture-pastille{background:#8a1a1a}
    .pastille.promo{background:#d62828}
    .prix-promo{color:inherit}
    .prix{font-size:1.9rem}
    .prix .prix-barre{display:block;margin:0 0 .1rem;font-size:1.1rem}
    .description{color:var(--mobile-text,#17392d);font-size:1.05rem;line-height:1.4}
  `,
})
export class DetailProduit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CatalogueService);
  private readonly destroyRef = inject(DestroyRef);
  readonly visuels = inject(VisuelsProduit);
  readonly compteur = inject(CompteurPanierService);

  private requete?: Subscription;

  readonly produit = signal<Produit | null>(null);
  readonly similaires = signal<readonly Produit[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly index = signal(0);

  readonly piste = viewChild<ElementRef<HTMLElement>>('piste');

  readonly galerie = computed(() => {
    const p = this.produit();
    return p ? this.visuels.toutes(p, 'miniature') : [];
  });
  readonly prix = computed(() => formaterPrix(this.produit()?.prix ?? '0'));
  readonly promoActive = computed(() => this.produit()?.promo_active === true && !!this.produit()?.prix_promo);
  readonly prixPromo = computed(() => formaterPrix(this.produit()?.prix_promo ?? this.produit()?.prix ?? '0'));
  readonly pourcentage = computed(() => Number(Number(this.produit()?.promo_pourcentage ?? 0).toFixed(2)));
  readonly disponible = computed(() => Number(this.produit()?.stock ?? 0) > 0);

  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((parametres) => this.charger(parametres.get('id') ?? ''));
  }

  surDefilement(): void {
    const piste = this.piste()?.nativeElement;
    if (!piste || piste.clientWidth === 0) return;
    this.index.set(Math.round(piste.scrollLeft / piste.clientWidth));
  }

  aller(position: number): void {
    const piste = this.piste()?.nativeElement;
    if (!piste) return;
    this.index.set(position);
    if (typeof piste.scrollTo === 'function') {
      piste.scrollTo({ left: position * piste.clientWidth, behavior: 'smooth' });
    }
  }

  private charger(id: string): void {
    this.requete?.unsubscribe();
    this.chargement.set(true);
    this.erreur.set('');
    this.produit.set(null);
    this.similaires.set([]);
    this.index.set(0);
    this.requete = this.service
      .obtenirProduit(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (produit) => {
          this.produit.set(produit);
          this.chargement.set(false);
          this.chargerSimilaires(produit);
        },
        error: (erreur: unknown) => {
          this.erreur.set(this.messageErreur(erreur));
          this.chargement.set(false);
        },
      });
  }

  private chargerSimilaires(produit: Produit): void {
    this.service
      .listerProduits({ categorie: produit.categorie.id, page_size: 9 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reponse) =>
          this.similaires.set(reponse.results.filter((p) => p.id !== produit.id).slice(0, 6)),
        error: () => undefined,
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) return 'Impossible de joindre le serveur.';
      if (erreur.status === 404) return 'Ce produit n\u2019est plus disponible.';
    }
    return 'Impossible de charger ce produit. Veuillez r\u00e9essayer.';
  }
}

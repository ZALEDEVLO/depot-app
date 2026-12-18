import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Produit } from '../../../../core/catalogue/catalogue.models';
import { CompteurPanierService } from '../../../../core/panier/compteur-panier.service';
import { formaterPrix } from '../../catalogue.format';
import { VisuelsProduit } from '../../visuels-produit.service';
import { AjoutPanier } from '../ajout-panier/ajout-panier';

@Component({
  selector: 'app-carte-produit',
  imports: [RouterLink, AjoutPanier],
  template: `
    <article class="carte">
      <a class="lien" [routerLink]="['/catalogue/produits', produit().id]">
        <div class="photo">
          @if (promoActive()) {
            <span class="badge-promo">PROMO -{{ pourcentage() }}%</span>
          }
          @if (visuel(); as v) {
            <img [src]="v.url" [alt]="v.alternatif" loading="lazy" decoding="async" (error)="visuels.signalerErreur(produit().id, v.url)" />
          } @else {
            <div class="sans-photo" role="img" [attr.aria-label]="'Photo indisponible pour ' + produit().nom">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9" /></svg>
            </div>
          }
        </div>
        <h3>{{ produit().nom }}</h3>
      </a>
      <div class="pied">
        <p class="prix"><span class="masque">Prix unitaire : </span>@if (promoActive()) { <s class="prix-barre">{{ prix() }}</s> <span class="prix-promo">{{ prixPromo() }}</span> } @else { {{ prix() }} }</p>
        <app-ajout-panier [produit]="produit()" [compact]="true" (panierMisAJour)="compteur.appliquer($event)" />
      </div>
    </article>
  `,
  styles: `
    :host{display:block;min-width:0}
    .carte{display:flex;flex-direction:column;height:100%;min-width:0;overflow:hidden;border:1px solid var(--mobile-border,#dce7df);border-radius:.9rem;background:#fff;box-shadow:0 2px 8px #17392d0a}
    .lien{display:block;color:inherit;text-decoration:none}
    .lien:focus-visible{outline:3px solid #1675c5;outline-offset:2px;border-radius:.6rem}
    .photo{position:relative;isolation:isolate;aspect-ratio:4/3;margin:.5rem .5rem .55rem;overflow:hidden;border-radius:.7rem;background:#f3f5f4}
    .photo img{position:absolute;inset:0;box-sizing:border-box;width:100%;height:100%;padding:.15rem;object-fit:contain;mix-blend-mode:multiply}
    .sans-photo{display:grid;place-items:center;width:100%;height:100%;color:#71877a}
    .sans-photo svg{width:2rem;height:2rem;fill:none;stroke:currentColor;stroke-width:1.5}
    h3{margin:0 0 .4rem;padding:0 .55rem;font-size:.9rem;font-weight:700;line-height:1.3;max-height:2.6em;overflow:hidden;overflow-wrap:anywhere}
    .pied{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.4rem;margin-top:auto;padding:0 .55rem .55rem}
    app-ajout-panier{display:contents}
    .prix{margin:0;color:var(--mobile-primary,#145e48);font-size:.9rem;font-weight:800;overflow-wrap:anywhere}
    .masque{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    .badge-promo{position:absolute;top:.4rem;left:.4rem;z-index:1;padding:.15rem .55rem;border-radius:999px;background:#c53030;color:#fff;font-size:.7rem;font-weight:800}
    .prix-barre{margin-right:.3rem;color:#71877a;font-size:.75rem;font-weight:500;text-decoration:line-through}
    .prix-promo{color:#c53030}
    .prix-barre{display:block;margin:0 0 .1rem;font-size:.72rem}
    .prix-promo{color:inherit}
  `,
})
export class CarteProduit {
  readonly produit = input.required<Produit>();
  readonly visuels = inject(VisuelsProduit);
  readonly compteur = inject(CompteurPanierService);
  readonly visuel = computed(() => this.visuels.miniature(this.produit()));
  readonly prix = computed(() => formaterPrix(this.produit().prix));
  readonly promoActive = computed(() => this.produit().promo_active === true && !!this.produit().prix_promo);
  readonly prixPromo = computed(() => formaterPrix(this.produit().prix_promo ?? this.produit().prix));
  readonly pourcentage = computed(() => Number(Number(this.produit().promo_pourcentage ?? 0).toFixed(2)));
}

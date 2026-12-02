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
        <p class="prix"><span class="masque">Prix unitaire : </span>{{ prix() }}</p>
        <app-ajout-panier [produit]="produit()" [compact]="true" (panierMisAJour)="compteur.appliquer($event)" />
      </div>
    </article>
  `,
  styles: `
    :host{display:block;min-width:0}
    .carte{display:flex;flex-direction:column;height:100%;min-width:0;overflow:hidden;border:1px solid var(--mobile-border,#dce7df);border-radius:.9rem;background:#fff;box-shadow:0 2px 8px #17392d0a}
    .lien{display:block;color:inherit;text-decoration:none}
    .lien:focus-visible{outline:3px solid #1675c5;outline-offset:2px;border-radius:.6rem}
    .photo{position:relative;height:8.5rem;margin:0 0 .5rem;overflow:hidden;background:#f4f7f4}
    .photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .sans-photo{display:grid;place-items:center;width:100%;height:100%;color:#71877a}
    .sans-photo svg{width:2rem;height:2rem;fill:none;stroke:currentColor;stroke-width:1.5}
    h3{margin:0 0 .4rem;padding:0 .55rem;font-size:.9rem;font-weight:700;line-height:1.3;max-height:2.6em;overflow:hidden;overflow-wrap:anywhere}
    .pied{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.4rem;margin-top:auto;padding:0 .55rem .55rem}
    app-ajout-panier{display:contents}
    .prix{margin:0;color:var(--mobile-primary,#145e48);font-size:.9rem;font-weight:800;overflow-wrap:anywhere}
    .masque{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  `,
})
export class CarteProduit {
  readonly produit = input.required<Produit>();
  readonly visuels = inject(VisuelsProduit);
  readonly compteur = inject(CompteurPanierService);
  readonly visuel = computed(() => this.visuels.produit(this.produit()));
  readonly prix = computed(() => formaterPrix(this.produit().prix));
}

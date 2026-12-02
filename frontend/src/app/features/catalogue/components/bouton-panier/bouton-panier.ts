import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CompteurPanierService } from '../../../../core/panier/compteur-panier.service';

@Component({
  selector: 'app-bouton-panier',
  imports: [RouterLink],
  template: `
    <a class="bouton-panier" routerLink="/panier" [attr.aria-label]="libelle()">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#dp-cart" /></svg>
      @if (compteur.produitsDistincts() > 0) {
        <span class="pastille" aria-hidden="true">{{ compteur.produitsDistincts() }}</span>
      }
    </a>
  `,
  styles: `
    :host{display:inline-flex}
    .bouton-panier{position:relative;display:grid;place-items:center;width:2.6rem;height:2.6rem;border-radius:50%;border:1px solid var(--mobile-border,#dce7df);background:#fff;color:var(--mobile-text,#17392d);text-decoration:none}
    svg{width:1.35rem;height:1.35rem;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .pastille{position:absolute;top:-.3rem;right:-.3rem;min-width:1.2rem;height:1.2rem;padding:0 .3rem;border-radius:999px;background:var(--mobile-primary,#145e48);color:#fff;font-size:.7rem;font-weight:800;line-height:1.2rem;text-align:center}
    .bouton-panier:focus-visible{outline:3px solid #1675c5;outline-offset:3px}
  `,
})
export class BoutonPanier implements OnInit {
  readonly compteur = inject(CompteurPanierService);

  readonly libelle = computed(() => {
    const n = this.compteur.produitsDistincts();
    if (n === 0) return 'Panier vide';
    return n === 1 ? 'Panier, 1 produit' : `Panier, ${n} produits`;
  });

  ngOnInit(): void {
    this.compteur.charger();
  }
}

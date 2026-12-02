import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-barre-recherche-icone',
  template: `
    @if (ouvert()) {
      <form class="champ" role="search" (submit)="soumettre($event)">
        <button class="icone" type="submit" aria-label="Rechercher" title="Rechercher">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        </button>
        <input #saisie type="search" aria-label="Rechercher un produit" placeholder="Rechercher un produit" enterkeyhint="search" [value]="valeur()" (input)="valeur.set(saisie.value)" />
        <button class="icone" type="button" aria-label="Fermer la recherche" title="Fermer" (click)="fermer()">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
      </form>
    } @else {
      <button class="ligne" type="button" aria-label="Ouvrir la recherche" (click)="ouvrir()">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <span>{{ invite() }}</span>
      </button>
    }
  `,
  styles: `
    :host{display:block;min-width:0}
    svg{width:1.3rem;height:1.3rem;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
    .ligne{display:flex;align-items:center;gap:.5rem;width:100%;min-height:2.6rem;padding:0;border:0;background:transparent;color:var(--mobile-muted,#526e5f);font:inherit;font-size:.95rem;text-align:left;cursor:pointer}
    .ligne svg{color:var(--mobile-primary,#145e48)}
    .champ{display:flex;align-items:center;height:2.85rem;padding:0 .35rem 0 .5rem;border:1px solid var(--mobile-border,#dce7df);border-radius:999px;background:#fff}
    .champ:focus-within{border-color:var(--mobile-primary,#145e48)}
    .champ input{flex:1;min-width:0;height:100%;padding:0 .5rem;border:0;background:transparent;font:inherit;font-size:.95rem;color:var(--mobile-text,#17392d);outline:none}
    .icone{display:grid;place-items:center;flex:0 0 2.2rem;width:2.2rem;height:2.2rem;padding:0;border:0;border-radius:50%;background:transparent;color:var(--mobile-primary,#145e48);cursor:pointer}
    button:focus-visible{outline:3px solid #1675c5;outline-offset:2px}
  `,
})
export class BarreRechercheIcone {
  readonly invite = input('Rechercher un produit');
  readonly recherche = output<string>();
  readonly ouvert = signal(false);
  readonly valeur = signal('');

  private readonly saisie = viewChild<ElementRef<HTMLInputElement>>('saisie');
  private active = false;

  ouvrir(): void {
    this.ouvert.set(true);
    setTimeout(() => this.saisie()?.nativeElement.focus());
  }

  soumettre(evenement: Event): void {
    evenement.preventDefault();
    this.active = true;
    this.recherche.emit(this.valeur().trim());
  }

  fermer(): void {
    this.valeur.set('');
    this.ouvert.set(false);
    if (this.active) {
      this.active = false;
      this.recherche.emit('');
    }
  }
}

import { IdentiteClientService } from './core/auth/identite-client.service';
import { IdentiteDepotService, lignesEntreprise } from './core/auth/identite-depot.service';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { App } from './app';
import { AuthService } from './core/auth/auth.service';
import { UtilisateurConnecte } from './core/auth/auth.models';

@Component({ template: '' })
class PageTest {}

describe('Structure mobile client - lot catalogue', () => {
  let fixture: ComponentFixture<App>;
  let app: App;
  const utilisateur = signal<UtilisateurConnecte | null>(null);
  const nomEntreprise = signal('NAFORE DIAMA BUSINESS');
  const deconnecter = vi.fn<() => Observable<{ detail: string }>>(() => {
    utilisateur.set(null);
    nomEntreprise.set('NAFORE DIAMA BUSINESS');
    return of({ detail: 'Déconnexion réussie.' });
  });
  const vendeur: UtilisateurConnecte = { id: 'vendeur', nom: 'Mamadou Test', email: 'vendeur@example.com', role: 'VENDEUR' };
  const client: UtilisateurConnecte = { id: 'client', nom: 'Awa Diop', email: 'client@example.com', role: 'CLIENT' };

  beforeEach(async () => {
    utilisateur.set(null);
    deconnecter.mockReset();
    deconnecter.mockImplementation(() => {
      utilisateur.set(null);
      return of({ detail: 'Déconnexion réussie.' });
    });
    await TestBed.configureTestingModule({ imports: [App], providers: [
      provideRouter([
        { path: 'connexion', component: PageTest }, { path: 'catalogue', component: PageTest },
        { path: 'panier', component: PageTest }, { path: 'commandes', component: PageTest },
        { path: 'vendeur/produits', component: PageTest },
        { path: 'vendeur/produits/nouveau', component: PageTest },
      ]),
      { provide: IdentiteClientService, useValue: { nom: () => 'NAFORE DIAMA BUSINESS', lignes: () => ['NAFORE DIAMA', 'BUSINESS'], erreur: () => false, charger: vi.fn() } },
      { provide: IdentiteDepotService, useValue: {
        nom: nomEntreprise.asReadonly(), lignes: () => lignesEntreprise(nomEntreprise()),
        erreur: () => false, charger: vi.fn(),
      } },
      { provide: AuthService, useValue: {
        utilisateur: utilisateur.asReadonly(), estConnecte: () => utilisateur() !== null, deconnecter,
      } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(App);
    app = fixture.componentInstance;
    await fixture.whenStable();
  });
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }

  it('conserve les quatre onglets et la destination du compte', async () => {
    utilisateur.set(client); await fixture.whenStable();
    expect(Array.from(element().querySelectorAll('.client-bottom a span')).map((s)=>s.textContent?.trim())).toEqual(['Catalogue','Panier','Commandes','Compte']);
    expect(element().querySelector('.client-bottom a[href="/connexion"]')).not.toBeNull();
    expect(element().querySelector('.app-shell.shell-client')).not.toBeNull();
    expect(element().querySelector('.sidebar')).toBeNull();
  });
  it('actualise l’onglet actif du catalogue vers le compte', async () => {
    utilisateur.set(client); await TestBed.inject(Router).navigateByUrl('/catalogue'); await fixture.whenStable();
    expect(element().querySelector('.client-bottom a[href="/catalogue"]')?.getAttribute('aria-current')).toBe('page');
    await TestBed.inject(Router).navigateByUrl('/connexion'); await fixture.whenStable();
    expect(element().querySelector('.client-bottom a[href="/connexion"]')?.getAttribute('aria-current')).toBe('page');
    expect(element().querySelector('.client-bottom a[href="/catalogue"]')?.getAttribute('aria-current')).toBeNull();
  });
  it('ne donne pas la structure mobile client au vendeur ou à une session anonyme', async () => {
    utilisateur.set(vendeur); await fixture.whenStable();
    expect(element().querySelector('.shell-client')).toBeNull();
    expect(element().querySelectorAll('.navigation-vendeur a')).toHaveLength(5);
    expect(element().querySelector('.client-bottom')).toBeNull();
    utilisateur.set(null); await fixture.whenStable();
    expect(element().querySelector('.client-bottom')).toBeNull();
  });
  it('garde la déconnexion réelle depuis le bouton de l’en-tête client', async () => {
    utilisateur.set(client); await fixture.whenStable();
    element().querySelector<HTMLButtonElement>('.barre-client .deconnexion')!.click();
    await fixture.whenStable();
    expect(deconnecter).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/connexion');
    expect(element().querySelector('.client-bottom')).toBeNull();
  });
});

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { App } from './app';
import { AuthService } from './core/auth/auth.service';
import { UtilisateurConnecte } from './core/auth/auth.models';

@Component({ template: '' })
class PageTest {}

describe('Structure visuelle vendeur PC et client mobile', () => {
  let fixture: ComponentFixture<App>;
  let app: App;
  const utilisateur = signal<UtilisateurConnecte | null>(null);
  const deconnecter = vi.fn<() => Observable<{ detail: string }>>(() => {
    utilisateur.set(null);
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
      { provide: AuthService, useValue: {
        utilisateur: utilisateur.asReadonly(), estConnecte: () => utilisateur() !== null, deconnecter,
      } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(App);
    app = fixture.componentInstance;
    await fixture.whenStable();
  });
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }

  it('conserve le titre, le contenu principal et le lien d’évitement', () => {
    expect(element().querySelector('h1')?.textContent).toBe('Mon compte');
    expect(element().querySelector('main#contenu-principal router-outlet')).not.toBeNull();
    expect(element().querySelector('a[href="#contenu-principal"]')).not.toBeNull();
  });
  it('n’affiche aucun menu métier sans connexion', () => {
    expect(element().querySelector('.sidebar')).toBeNull();
    expect(element().querySelector('.client-bottom')).toBeNull();
    expect(element().querySelector('a[href="/connexion"]')).not.toBeNull();
  });
  it('affiche le menu vendeur avec ses quatre rubriques et le raccourci de création', async () => {
    utilisateur.set(vendeur);
    await fixture.whenStable();
    expect(element().querySelectorAll('.navigation-vendeur a').length).toBe(4);
    expect(element().querySelector('a[href="/vendeur/produits/nouveau"]')).not.toBeNull();
    expect(element().querySelector('.client-bottom')).toBeNull();
    expect(element().querySelector('a[href="/panier"]')).toBeNull();
  });
  it('affiche les quatre destinations mobiles client et masque le vendeur', async () => {
    utilisateur.set(client);
    await fixture.whenStable();
    expect(element().querySelectorAll('.client-bottom a').length).toBe(4);
    for (const chemin of ['/catalogue', '/panier', '/commandes', '/connexion']) {
      expect(element().querySelector(`.client-bottom a[href="${chemin}"]`)).not.toBeNull();
    }
    expect(element().querySelector('.sidebar')).toBeNull();
    expect(element().textContent).toContain('Votre espace de commande');
  });
  it('n’affiche pas de menu vendeur pour un administrateur', async () => {
    utilisateur.set({ ...vendeur, role: 'ADMINISTRATEUR' });
    await fixture.whenStable();
    expect(element().querySelector('.sidebar')).toBeNull();
    expect(element().querySelector('.client-bottom')).toBeNull();
  });
  it('ouvre et ferme le menu vendeur compact depuis les boutons', async () => {
    utilisateur.set(vendeur);
    await fixture.whenStable();
    const ouverture = element().querySelector('[aria-controls="navigation-vendeur"]') as HTMLButtonElement;
    ouverture.click();
    await fixture.whenStable();
    expect(ouverture.getAttribute('aria-expanded')).toBe('true');
    expect(element().querySelector('.sidebar.ouverte')).not.toBeNull();
    (element().querySelector('[aria-label="Fermer le menu vendeur"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(ouverture.getAttribute('aria-expanded')).toBe('false');
  });
  it('ferme le menu avec la touche Echap', async () => {
    utilisateur.set(vendeur);
    await fixture.whenStable();
    app.basculerMenu();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(app.menuOuvert()).toBe(false);
  });
  it('met en évidence le lien catalogue actif', async () => {
    utilisateur.set(client);
    await TestBed.inject(Router).navigateByUrl('/catalogue');
    await fixture.whenStable();
    const lien = element().querySelector('.client-bottom a[href="/catalogue"]');
    expect(lien?.classList.contains('actif')).toBe(true);
    expect(lien?.getAttribute('aria-current')).toBe('page');
  });
  it('met à jour le titre vendeur et ferme le menu après navigation', async () => {
    utilisateur.set(vendeur);
    await fixture.whenStable();
    app.basculerMenu();
    await TestBed.inject(Router).navigateByUrl('/vendeur/produits/nouveau');
    await fixture.whenStable();
    expect(app.titrePage()).toBe('Ajouter un produit');
    expect(app.menuOuvert()).toBe(false);
  });
  it('réutilise la déconnexion existante et revient au compte', async () => {
    utilisateur.set(client);
    await fixture.whenStable();
    app.deconnecter();
    await fixture.whenStable();
    expect(deconnecter).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/connexion');
    expect(element().querySelector('.client-bottom')).toBeNull();
  });
  it('empêche les doubles demandes de déconnexion', () => {
    utilisateur.set(vendeur);
    const reponse = new Subject<{ detail: string }>();
    deconnecter.mockReturnValue(reponse);
    app.deconnecter();
    app.deconnecter();
    expect(deconnecter).toHaveBeenCalledTimes(1);
    expect(app.deconnexionEnCours()).toBe(true);
    utilisateur.set(null);
    reponse.next({ detail: 'Déconnecté.' });
    reponse.complete();
    expect(app.deconnexionEnCours()).toBe(false);
  });
  it('affiche un avertissement si la déconnexion serveur échoue', async () => {
    utilisateur.set(client);
    deconnecter.mockImplementation(() => {
      utilisateur.set(null);
      return throwError(() => new Error('Réseau indisponible'));
    });
    app.deconnecter();
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('serveur');
    expect(TestBed.inject(Router).url).toBe('/connexion');
    expect(app.deconnexionEnCours()).toBe(false);
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AuthService } from './auth.service';
import { UtilisateurConnecte } from './auth.models';
import { accueilGuard, vendeurGuard, destinationApresConnexion } from './accueil-vendeur.guard';

describe('Accueil et accès au tableau de bord vendeur', () => {
  const compte = signal<UtilisateurConnecte | null>(null);
  const vendeur: UtilisateurConnecte = { id: 'vendeur', nom: 'Vendeur', email: 'v@example.com', role: 'VENDEUR' };
  beforeEach(() => {
    compte.set(null);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { utilisateur: compte.asReadonly(), estConnecte: () => compte() !== null } }] });
  });
  function accueil(): string {
    const resultat = TestBed.runInInjectionContext(() => accueilGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    return TestBed.inject(Router).serializeUrl(resultat as UrlTree);
  }
  function acces() { return TestBed.runInInjectionContext(() => vendeurGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)); }
  it('dirige l’accueil vendeur vers le tableau de bord', () => {
    compte.set(vendeur); expect(accueil()).toBe('/vendeur/tableau-de-bord');
  });
  it('conserve la connexion comme accueil anonyme', () => { expect(accueil()).toBe('/connexion'); });
  it('ne change pas l’accueil du client', () => {
    compte.set({ ...vendeur, role: 'CLIENT' }); expect(accueil()).toBe('/connexion');
  });
  it('autorise le tableau de bord au vendeur connecté', () => { compte.set(vendeur); expect(acces()).toBe(true); });
  it('refuse le tableau de bord au client', () => {
    compte.set({ ...vendeur, role: 'CLIENT' }); expect(TestBed.inject(Router).serializeUrl(acces() as UrlTree)).toBe('/connexion');
  });
  it('refuse le tableau de bord sans connexion', () => {
    expect(TestBed.inject(Router).serializeUrl(acces() as UrlTree)).toBe('/connexion');
  });
  it('choisit le tableau de bord après une connexion vendeur normale', () => {
    expect(destinationApresConnexion('VENDEUR', null)).toBe('/vendeur/tableau-de-bord');
  });
  it('conserve un retour explicite vers une commande vendeur', () => {
    expect(destinationApresConnexion('VENDEUR', '/vendeur/commandes/abc')).toBe('/vendeur/commandes/abc');
  });
  it('permet un retour explicite vers la fiche du compte', () => {
    expect(destinationApresConnexion('VENDEUR', '/connexion')).toBe('/connexion');
  });
  it('rejette les destinations externes et les préfixes non autorisés', () => {
    for (const retour of ['https://exemple.com', '//exemple.com', '/vendeur/produits-piege', '/administration']) {
      expect(destinationApresConnexion('VENDEUR', retour)).toBe('/vendeur/tableau-de-bord');
    }
  });
  it('conserve les parcours client sans le diriger vers le vendeur', () => {
    expect(destinationApresConnexion('CLIENT', '/panier')).toBe('/panier');
    expect(destinationApresConnexion('CLIENT', null)).toBeNull();
    expect(destinationApresConnexion('CLIENT', '/vendeur/tableau-de-bord')).toBeNull();
  });
});

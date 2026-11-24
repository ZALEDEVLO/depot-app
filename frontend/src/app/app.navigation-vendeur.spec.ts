import { IdentiteClientService } from './core/auth/identite-client.service';
import { IdentiteDepotService, lignesEntreprise } from './core/auth/identite-depot.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';
import { UtilisateurConnecte } from './core/auth/auth.models';
import { AuthService } from './core/auth/auth.service';

describe('Navigation vendeur', () => {
  const utilisateur = signal<UtilisateurConnecte | null>(null);
  const nomEntreprise = signal('NAFORE DIAMA BUSINESS');

  const liensVendeur = [
    '/vendeur/commandes',
    '/vendeur/clients',
    '/vendeur/produits',
    '/vendeur/tableau-de-bord',
    '/vendeur/categories',
  ];

  beforeEach(async () => {
    utilisateur.set(null);
    nomEntreprise.set('NAFORE DIAMA BUSINESS');

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: IdentiteClientService, useValue: { nom: () => 'NAFORE DIAMA BUSINESS', lignes: () => ['NAFORE DIAMA', 'BUSINESS'], erreur: () => false, charger: vi.fn() } },
      { provide: IdentiteDepotService, useValue: {
        nom: nomEntreprise.asReadonly(), lignes: () => lignesEntreprise(nomEntreprise()),
        erreur: () => false, charger: vi.fn(),
      } },
      {
          provide: AuthService,
          useValue: {
            utilisateur: utilisateur.asReadonly(),
            estConnecte: () => utilisateur() !== null,
          },
        },
      ],
    }).compileComponents();
  });

  async function afficher(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('masque les liens vendeur sans connexion', async () => {
    const element = await afficher();

    for (const chemin of liensVendeur) {
      expect(
        element.querySelector(`a[href="${chemin}"]`),
      ).toBeNull();
    }
  });

  it('affiche les liens clients mais masque les liens vendeur pour un client', async () => {
    utilisateur.set({
      id: 'client-test',
      nom: 'Client Test',
      email: 'client@example.com',
      role: 'CLIENT',
    });

    const element = await afficher();

    expect(
      element.querySelector('a[href="/commandes"]'),
    ).not.toBeNull();

    for (const chemin of liensVendeur) {
      expect(
        element.querySelector(`a[href="${chemin}"]`),
      ).toBeNull();
    }

    expect(element.textContent).toContain(
      'Votre espace de commande',
    );
  });

  it('affiche les liens et le titre vendeur et masque le panier', async () => {
    utilisateur.set({
      id: 'vendeur-test',
      nom: 'Vendeur Test',
      email: 'vendeur@example.com',
      role: 'VENDEUR',
    });

    const element = await afficher();

    for (const chemin of liensVendeur) {
      expect(
        element.querySelector(`a[href="${chemin}"]`),
      ).not.toBeNull();
    }

    expect(
      element.querySelector('a[href="/panier"]'),
    ).toBeNull();

    expect(element.textContent).not.toContain('Espace vendeur — gestion du dépôt');
    expect(element.querySelector('.marque-entreprise')?.textContent).toContain('NAFORE DIAMA');
  });
});

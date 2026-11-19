import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../core/config/api.config';
import {
  Categorie,
  Produit,
} from '../../core/catalogue/catalogue.models';

import { Catalogue } from './catalogue';

describe('Catalogue', () => {
  let fixture: ComponentFixture<Catalogue>;
  let composant: Catalogue;
  let httpTesting: HttpTestingController;

  const urlCategories = '/api/catalogue/categories/';
  const urlProduits = '/api/catalogue/produits/';

  const categorie: Categorie = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: '',
    image: null,
    ordre_affichage: 1,
  };

  const produit: Produit = {
    id: '22222222-2222-4222-8222-222222222222',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: 'Riz du dépôt',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '1.000',
    categorie,
    images: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Catalogue],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(Catalogue);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function categoriesInitiales(
    next: string | null = null,
  ): void {
    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlCategories,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('1');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('100');

    requete.flush({
      count: next ? 2 : 1,
      next,
      previous: null,
      results: [categorie],
    });
  }

  function produitsInitiaux(
    results: readonly Produit[] = [produit],
    next: string | null = null,
  ): void {
    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('1');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('20');

    requete.flush({
      count: next ? 21 : results.length,
      next,
      previous: null,
      results,
    });
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement des produits',
    );
    expect(element().textContent).toContain(
      'Chargement des catégories',
    );

    categoriesInitiales();
    produitsInitiaux();

    await fixture.whenStable();

    expect(composant.chargement()).toBe(false);
    expect(composant.chargementCategories()).toBe(false);
  });

  it('affiche les produits et distingue la rupture de stock', async () => {
    categoriesInitiales();

    produitsInitiaux([
      produit,
      {
        ...produit,
        id: '33333333-3333-4333-8333-333333333333',
        nom: 'Huile',
        stock: '0.000',
      },
    ]);

    await fixture.whenStable();

    expect(element().querySelectorAll('article')).toHaveLength(2);
    expect(element().textContent).toContain('Sac de riz');
    expect(element().textContent).toContain('15000.00');
    const boutons = element().querySelectorAll<HTMLButtonElement>('app-ajout-panier button');
    expect(boutons).toHaveLength(2);
    expect(boutons[0].disabled).toBe(false);
    expect(boutons[0].textContent?.trim()).toBe('Ajouter');
    expect(boutons[1].disabled).toBe(true);
    expect(boutons[1].getAttribute('aria-label')).toContain('Rupture de stock');
  });

  it('affiche un catalogue vide sans message d’erreur', async () => {
    categoriesInitiales();
    produitsInitiaux([]);

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Aucun produit à afficher',
    );
    expect(composant.erreur()).toBe('');
    expect(element().querySelectorAll('article')).toHaveLength(0);
  });

  it('affiche un refus d’accès sans le confondre avec un catalogue vide', async () => {
    categoriesInitiales();

    httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    ).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Accès au catalogue refusé.',
    );
    expect(element().textContent).not.toContain(
      'Aucun produit à afficher',
    );
  });

  it('conserve les produits si le chargement des catégories échoue', async () => {
    httpTesting.expectOne(
      (demande) => demande.url === urlCategories,
    ).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    produitsInitiaux();

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Impossible de charger les catégories.',
    );
    expect(element().textContent).toContain('Sac de riz');
  });

  it('applique la recherche et la catégorie depuis la première page', async () => {
    categoriesInitiales();
    produitsInitiaux();

    composant.formulaire.setValue({
      search: '  riz  ',
      categorie: categorie.id,
    });

    composant.rechercher();

    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    );

    expect(
      requete.request.params.get('search'),
    ).toBe('riz');
    expect(
      requete.request.params.get('categorie'),
    ).toBe(categorie.id);
    expect(
      requete.request.params.get('page'),
    ).toBe('1');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [produit],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(1);
  });

  it('passe à la page suivante puis revient à la précédente', async () => {
    categoriesInitiales();
    produitsInitiaux(
      [produit],
      '/api/catalogue/produits/?page=2',
    );

    composant.suivante();

    const suivante = httpTesting.expectOne(
      (demande) =>
        demande.url === urlProduits &&
        demande.params.get('page') === '2',
    );

    suivante.flush({
      count: 21,
      next: null,
      previous: '/api/catalogue/produits/?page=1',
      results: [produit],
    });

    expect(composant.pageCourante()).toBe(2);

    composant.precedente();

    const precedente = httpTesting.expectOne(
      (demande) =>
        demande.url === urlProduits &&
        demande.params.get('page') === '1',
    );

    precedente.flush({
      count: 21,
      next: '/api/catalogue/produits/?page=2',
      previous: null,
      results: [produit],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(1);
  });

  it('ajoute les catégories de la page suivante', async () => {
    categoriesInitiales(
      '/api/catalogue/categories/?page=2',
    );
    produitsInitiaux();

    expect(composant.autresCategories()).toBe(true);

    composant.chargerCategories();

    const requete = httpTesting.expectOne(
      (demande) =>
        demande.url === urlCategories &&
        demande.params.get('page') === '2',
    );

    requete.flush({
      count: 2,
      next: null,
      previous: '/api/catalogue/categories/?page=1',
      results: [
        {
          ...categorie,
          id: '44444444-4444-4444-8444-444444444444',
          nom: 'Boissons',
        },
      ],
    });

    await fixture.whenStable();

    expect(composant.categories()).toHaveLength(2);
    expect(composant.autresCategories()).toBe(false);
    expect(element().textContent).toContain('Boissons');
  });

  it('permet de réessayer après une erreur serveur', async () => {
    categoriesInitiales();

    httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    ).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    expect(composant.erreur()).not.toBe('');

    composant.reessayer();

    produitsInitiaux();

    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
    expect(element().textContent).toContain('Sac de riz');
  });

  it('annule la requête précédente lorsqu’une nouvelle recherche commence', async () => {
    categoriesInitiales();

    const ancienneRequete = httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    );

    composant.formulaire.controls.search.setValue(
      'huile',
    );
    composant.rechercher();

    expect(ancienneRequete.cancelled).toBe(true);

    const nouvelleRequete = httpTesting.expectOne(
      (demande) =>
        demande.url === urlProduits &&
        demande.params.get('search') === 'huile',
    );

    nouvelleRequete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(composant.chargement()).toBe(false);
    expect(element().textContent).toContain(
      'Aucun produit à afficher',
    );
  });
});

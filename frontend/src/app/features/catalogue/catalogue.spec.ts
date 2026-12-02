import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../core/config/api.config';
import { Categorie, Produit } from '../../core/catalogue/catalogue.models';

import { Catalogue } from './catalogue';

describe('Accueil client (catalogue)', () => {
  let fixture: ComponentFixture<Catalogue>;
  let composant: Catalogue;
  let httpTesting: HttpTestingController;

  const urlCategories = '/api/catalogue/categories/';
  const urlProduits = '/api/catalogue/produits/';

  const categorie: Categorie = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: 'Riz, huile et c\u00e9r\u00e9ales',
    image: null,
    ordre_affichage: 1,
  };

  const produit: Produit = {
    id: '22222222-2222-4222-8222-222222222222',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: 'Riz du d\u00e9p\u00f4t',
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
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Catalogue);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.match((demande) => demande.url.includes('/panier'));
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function categoriesInitiales(liste: readonly Categorie[] = [categorie]): void {
    const requete = httpTesting.expectOne((d) => d.url === urlCategories);
    expect(requete.request.params.get('page')).toBe('1');
    expect(requete.request.params.get('page_size')).toBe('100');
    requete.flush({ count: liste.length, next: null, previous: null, results: liste });
  }

  function produitsInitiaux(
    results: readonly Produit[] = [produit],
    next: string | null = null,
  ): void {
    const requete = httpTesting.expectOne((d) => d.url === urlProduits);
    expect(requete.request.params.get('page')).toBe('1');
    expect(requete.request.params.get('page_size')).toBe('20');
    requete.flush({
      count: next ? 21 : results.length,
      next,
      previous: null,
      results,
    });
  }

  async function charger(
    liste: readonly Categorie[] = [categorie],
    produits: readonly Produit[] = [produit],
    suite: string | null = null,
  ): Promise<void> {
    categoriesInitiales(liste);
    produitsInitiaux(produits, suite);
    await fixture.whenStable();
  }

  it('affiche le chargement initial puis le termine', async () => {
    await fixture.whenStable();
    expect(element().textContent).toContain('Chargement des produits');

    categoriesInitiales();
    produitsInitiaux();
    await fixture.whenStable();

    expect(composant.chargement()).toBe(false);
    expect(element().textContent).not.toContain('Chargement des produits');
  });

  it('affiche un message de bienvenue', async () => {
    await charger();
    expect(composant.messageBienvenue()).toContain('Bienvenue');
    expect(element().querySelector('#titre-accueil')?.textContent).toContain('Bienvenue');
  });

  it('affiche les cat\u00e9gories avec leur description dans le bandeau', async () => {
    await charger();

    const diapo = element().querySelector('.bandeau .diapo')!;
    expect(diapo.querySelector('h3')?.textContent?.trim()).toBe('Alimentation');
    expect(diapo.querySelector('p')?.textContent).toContain('Riz, huile et c\u00e9r\u00e9ales');
    expect(diapo.querySelector('a.voir')?.getAttribute('href')).toBe(
      '/catalogue/categories/' + categorie.id,
    );
  });

  it('n\u2019affiche pas de paragraphe si la cat\u00e9gorie n\u2019a pas de description', async () => {
    await charger([{ ...categorie, description: '' }]);

    expect(element().querySelector('.bandeau .diapo h3')?.textContent?.trim()).toBe('Alimentation');
    expect(element().querySelector('.bandeau .diapo p')).toBeNull();
  });

  it('limite le bandeau \u00e0 six cat\u00e9gories et garde toutes les cat\u00e9gories dans la liste', async () => {
    const huit: Categorie[] = Array.from({ length: 8 }, (_, i) => ({
      ...categorie,
      id: 'cat-' + i,
      nom: 'Cat ' + i,
    }));
    await charger(huit);

    expect(composant.categoriesBandeau()).toHaveLength(6);
    expect(element().querySelectorAll('.bandeau .diapo')).toHaveLength(6);
    expect(element().querySelectorAll('.bandeau .points button')).toHaveLength(6);
    expect(element().querySelectorAll('.carte-categorie')).toHaveLength(8);
  });

  it('liste les cat\u00e9gories avec un lien vers leur page', async () => {
    await charger();

    const lien = element().querySelector('.carte-categorie')!;
    expect(lien.querySelector('.nom-categorie')?.textContent?.trim()).toBe('Alimentation');
    expect(lien.getAttribute('href')).toBe('/catalogue/categories/' + categorie.id);
  });

  it('affiche les produits dans la grille', async () => {
    const autre: Produit = { ...produit, id: '33333333-3333-4333-8333-333333333333', nom: 'Huile' };
    await charger([categorie], [produit, autre]);

    expect(element().querySelectorAll('app-carte-produit')).toHaveLength(2);
    expect(element().textContent).not.toContain('Aucun produit \u00e0 afficher');
  });

  it('affiche un catalogue vide sans message d\u2019erreur', async () => {
    await charger([categorie], []);

    expect(element().textContent).toContain('Aucun produit \u00e0 afficher');
    expect(composant.erreur()).toBe('');
    expect(element().querySelectorAll('app-carte-produit')).toHaveLength(0);
  });

  it('affiche un refus d\u2019acc\u00e8s sans le confondre avec un catalogue vide', async () => {
    categoriesInitiales();
    httpTesting
      .expectOne((d) => d.url === urlProduits)
      .flush({ detail: 'Acc\u00e8s refus\u00e9.' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();

    expect(element().textContent).toContain('Acc\u00e8s au catalogue refus\u00e9');
    expect(element().textContent).not.toContain('Aucun produit \u00e0 afficher');
  });

  it('conserve les produits si le chargement des cat\u00e9gories \u00e9choue', async () => {
    httpTesting
      .expectOne((d) => d.url === urlCategories)
      .flush({}, { status: 503, statusText: 'Service Unavailable' });
    produitsInitiaux();
    await fixture.whenStable();

    expect(element().textContent).toContain('Impossible de charger les cat\u00e9gories.');
    expect(element().querySelectorAll('app-carte-produit')).toHaveLength(1);
    expect(element().querySelector('.bandeau')).toBeNull();
  });

  it('applique la recherche depuis la premi\u00e8re page et masque bandeau et cat\u00e9gories', async () => {
    await charger();

    composant.rechercher('  riz  ');
    const requete = httpTesting.expectOne((d) => d.url === urlProduits);
    expect(requete.request.params.get('search')).toBe('riz');
    expect(requete.request.params.get('page')).toBe('1');
    requete.flush({ count: 1, next: null, previous: null, results: [produit] });
    await fixture.whenStable();

    expect(composant.rechercheActive()).toBe(true);
    expect(element().querySelector('.bandeau')).toBeNull();
    expect(element().querySelector('.carte-categorie')).toBeNull();
    expect(element().querySelector('#titre-produits')?.textContent).toContain('R\u00e9sultats');
  });

  it('r\u00e9affiche le bandeau quand la recherche est vid\u00e9e', async () => {
    await charger();

    composant.rechercher('riz');
    httpTesting
      .expectOne((d) => d.url === urlProduits)
      .flush({ count: 1, next: null, previous: null, results: [produit] });
    await fixture.whenStable();

    composant.rechercher('   ');
    httpTesting
      .expectOne((d) => d.url === urlProduits)
      .flush({ count: 1, next: null, previous: null, results: [produit] });
    await fixture.whenStable();

    expect(composant.rechercheActive()).toBe(false);
    expect(element().querySelector('.bandeau')).not.toBeNull();
  });

  it('charge la page suivante avec Voir plus puis masque le bouton', async () => {
    await charger([categorie], [produit], '/api/catalogue/produits/?page=2');

    const trouver = () =>
      Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.trim() === 'Voir plus de produits',
      );
    expect(trouver()).toBeDefined();

    trouver()!.click();
    const requete = httpTesting.expectOne(
      (d) => d.url === urlProduits && d.params.get('page') === '2',
    );
    requete.flush({
      count: 21,
      next: null,
      previous: '/api/catalogue/produits/?page=1',
      results: [{ ...produit, id: '44444444-4444-4444-8444-444444444444', nom: 'Sucre' }],
    });
    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(2);
    expect(element().querySelectorAll('app-carte-produit')).toHaveLength(2);
    expect(trouver()).toBeUndefined();
  });

  it('permet de r\u00e9essayer apr\u00e8s une erreur serveur', async () => {
    categoriesInitiales();
    httpTesting
      .expectOne((d) => d.url === urlProduits)
      .flush({}, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    expect(composant.erreur()).not.toBe('');

    composant.reessayer();
    produitsInitiaux();
    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
    expect(element().querySelectorAll('app-carte-produit')).toHaveLength(1);
  });

  it('annule la requ\u00eate pr\u00e9c\u00e9dente lorsqu\u2019une nouvelle recherche commence', async () => {
    categoriesInitiales();
    const ancienne = httpTesting.expectOne((d) => d.url === urlProduits);

    composant.rechercher('huile');
    expect(ancienne.cancelled).toBe(true);

    const nouvelle = httpTesting.expectOne(
      (d) => d.url === urlProduits && d.params.get('search') === 'huile',
    );
    nouvelle.flush({ count: 0, next: null, previous: null, results: [] });
    await fixture.whenStable();

    expect(composant.chargement()).toBe(false);
    expect(element().textContent).toContain('Aucun produit \u00e0 afficher');
  });
});
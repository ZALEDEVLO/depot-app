import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { CatalogueVendeurService } from './catalogue-vendeur.service';

describe('CatalogueVendeurService', () => {
  let service: CatalogueVendeurService;
  let httpTesting: HttpTestingController;

  const base = '/api/vendeur/catalogue';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });

    service = TestBed.inject(CatalogueVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function pageVide() {
    return {
      count: 0,
      next: null,
      previous: null,
      results: [],
    };
  }

  it('consulte les produits sans paramètres par défaut', async () => {
    const resultat = firstValueFrom(service.listerProduits());

    const requete = httpTesting.expectOne(`${base}/produits/`);

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);

    requete.flush(pageVide());

    expect(await resultat).toEqual(pageVide());
  });

  it('transmet les filtres et la pagination', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        search: '  Riz  ',
        categorie: 'categorie-test',
        inclure_archives: true,
        page: 2,
        page_size: 10,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === `${base}/produits/`,
    );

    expect(requete.request.params.get('search')).toBe('Riz');
    expect(requete.request.params.get('categorie')).toBe('categorie-test');
    expect(requete.request.params.get('inclure_archives')).toBe('true');
    expect(requete.request.params.get('page')).toBe('2');
    expect(requete.request.params.get('page_size')).toBe('10');

    requete.flush(pageVide());

    await resultat;
  });

  it('omet les filtres texte vides et transmet false', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        search: ' ',
        categorie: '',
        inclure_archives: false,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === `${base}/produits/`,
    );

    expect(requete.request.params.has('search')).toBe(false);
    expect(requete.request.params.has('categorie')).toBe(false);
    expect(requete.request.params.get('inclure_archives')).toBe('false');

    requete.flush(pageVide());

    await resultat;
  });

  it('consulte le détail sans convertir les valeurs décimales', async () => {
    const resultat = firstValueFrom(
      service.obtenirProduit('produit-test'),
    );

    const requete = httpTesting.expectOne(
      `${base}/produits/produit-test/`,
    );

    expect(requete.request.method).toBe('GET');

    requete.flush({
      id: 'produit-test',
      prix: '15000.00',
      stock: '10.000',
      quantite_minimale: '1.000',
    });

    const produit = await resultat;

    expect(produit.prix).toBe('15000.00');
    expect(produit.stock).toBe('10.000');
    expect(produit.quantite_minimale).toBe('1.000');
  });

  it('charge toutes les pages de catégories', async () => {
    const resultat = firstValueFrom(service.toutesCategories());

    const premiere = httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/categories/` &&
        demande.params.get('page') === '1',
    );

    expect(premiere.request.params.get('page_size')).toBe('100');

    premiere.flush({
      count: 2,
      next: `${base}/categories/?page=2`,
      previous: null,
      results: [{ id: 'categorie-1', nom: 'Alimentation' }],
    });

    httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/categories/` &&
        demande.params.get('page') === '2',
    ).flush({
      count: 2,
      next: null,
      previous: `${base}/categories/?page=1`,
      results: [{ id: 'categorie-2', nom: 'Entretien' }],
    });

    expect((await resultat).map((categorie) => categorie.id)).toEqual([
      'categorie-1',
      'categorie-2',
    ]);
  });

  it('transmet un refus sans répéter la requête', async () => {
    const resultat = firstValueFrom(service.listerProduits());

    const refus = expect(resultat).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(`${base}/produits/`).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await refus;

    httpTesting.expectNone(`${base}/produits/`);
  });
});

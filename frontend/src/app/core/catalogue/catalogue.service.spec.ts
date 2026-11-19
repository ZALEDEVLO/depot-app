import {
  HttpErrorResponse,
  provideHttpClient,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  Categorie,
  PageCatalogue,
  Produit,
} from './catalogue.models';
import { CatalogueService } from './catalogue.service';

describe('CatalogueService', () => {
  let service: CatalogueService;
  let httpTesting: HttpTestingController;

  const urlCategories = '/api/catalogue/categories/';
  const urlProduits = '/api/catalogue/produits/';

  const categorie: Categorie = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: 'Produits alimentaires',
    image: null,
    ordre_affichage: 1,
  };

  const produit: Produit = {
    id: '22222222-2222-4222-8222-222222222222',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: 'Riz disponible au dépôt',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '1.000',
    categorie,
    images: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        image: '/media/produits/images/riz.jpg',
        texte_alternatif: 'Sac de riz',
        ordre_affichage: 0,
        est_principale: true,
      },
    ],
  };

  const pageCategories: PageCatalogue<Categorie> = {
    count: 1,
    next: null,
    previous: null,
    results: [categorie],
  };

  const pageProduits: PageCatalogue<Produit> = {
    count: 1,
    next: null,
    previous: null,
    results: [produit],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    });

    service = TestBed.inject(CatalogueService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('charge une page de catégories', async () => {
    const resultat = firstValueFrom(
      service.listerCategories(),
    );

    const requete = httpTesting.expectOne(
      urlCategories,
    );

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(pageCategories);

    expect(await resultat).toEqual(pageCategories);
  });

  it('charge une page de produits sans convertir les décimaux', async () => {
    const resultat = firstValueFrom(
      service.listerProduits(),
    );

    const requete = httpTesting.expectOne(
      urlProduits,
    );

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);

    requete.flush(pageProduits);

    const reponse = await resultat;

    expect(reponse).toEqual(pageProduits);
    expect(reponse.results[0].prix).toBe('15000.00');
    expect(reponse.results[0].stock).toBe('10.000');
    expect(reponse.results[0].categorie).toEqual(
      categorie,
    );
    expect(reponse.results[0].images).toHaveLength(1);
  });

  it('charge le détail d’un produit', async () => {
    const url = `${urlProduits}${produit.id}/`;

    const resultat = firstValueFrom(
      service.obtenirProduit(produit.id),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('GET');

    requete.flush(produit);

    expect(await resultat).toEqual(produit);
  });

  it('transmet la recherche sans espaces extérieurs', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        search: '  riz & huile  ',
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) =>
        demande.url === urlProduits &&
        demande.params.get('search') === 'riz & huile',
    );

    expect(
      requete.request.params.keys(),
    ).toEqual(['search']);

    requete.flush(pageProduits);

    await resultat;
  });

  it('transmet le filtre de catégorie', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        categorie: categorie.id,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) =>
        demande.url === urlProduits &&
        demande.params.get('categorie') === categorie.id,
    );

    expect(
      requete.request.params.has('search'),
    ).toBe(false);

    requete.flush(pageProduits);

    await resultat;
  });

  it('combine pagination, recherche et catégorie', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        page: 2,
        page_size: 10,
        search: 'riz',
        categorie: categorie.id,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('2');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('10');
    expect(
      requete.request.params.get('search'),
    ).toBe('riz');
    expect(
      requete.request.params.get('categorie'),
    ).toBe(categorie.id);

    requete.flush({
      count: 11,
      next: null,
      previous: '/api/catalogue/produits/?page=1',
      results: [produit],
    });

    const reponse = await resultat;

    expect(reponse.count).toBe(11);
    expect(reponse.previous).not.toBeNull();
  });

  it('transmet la pagination des catégories', async () => {
    const resultat = firstValueFrom(
      service.listerCategories({
        page: 2,
        page_size: 5,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlCategories,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('2');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('5');

    requete.flush(pageCategories);

    await resultat;
  });

  it('omet les filtres contenant uniquement des espaces', async () => {
    const resultat = firstValueFrom(
      service.listerProduits({
        search: '   ',
        categorie: '   ',
      }),
    );

    const requete = httpTesting.expectOne(
      urlProduits,
    );

    expect(
      requete.request.params.keys(),
    ).toEqual([]);

    requete.flush(pageProduits);

    await resultat;
  });

  it('accepte un catalogue vide', async () => {
    const resultat = firstValueFrom(
      service.listerProduits(),
    );

    const pageVide: PageCatalogue<Produit> = {
      count: 0,
      next: null,
      previous: null,
      results: [],
    };

    httpTesting
      .expectOne(urlProduits)
      .flush(pageVide);

    expect(await resultat).toEqual(pageVide);
  });

  it('transmet les erreurs de permission et de produit introuvable', async () => {
    const liste = firstValueFrom(
      service.listerProduits(),
    );
    const refusListe = expect(liste).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(urlProduits).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await refusListe;

    const urlDetail = `${urlProduits}${produit.id}/`;

    const detail = firstValueFrom(
      service.obtenirProduit(produit.id),
    );
    const refusDetail = expect(detail).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    httpTesting.expectOne(urlDetail).flush(
      { detail: 'Produit introuvable.' },
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await refusDetail;
  });
});

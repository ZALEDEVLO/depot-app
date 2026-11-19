import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  CategoriesVendeurService,
} from './categories-vendeur.service';

describe('CategoriesVendeurService', () => {
  let service: CategoriesVendeurService;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/catalogue/categories/';
  const id = '11111111-1111-4111-8111-111111111111';

  const donnees = {
    nom: '  Alimentation  ',
    description: '  Produits alimentaires  ',
    ordre_affichage: 2,
  };

  const corpsAttendu = {
    nom: 'Alimentation',
    description: 'Produits alimentaires',
    ordre_affichage: 2,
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

    service = TestBed.inject(CategoriesVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('consulte la liste paginée', async () => {
    const resultat = firstValueFrom(
      service.lister(2),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === url,
    );

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.get('page')).toBe('2');
    expect(requete.request.params.get('page_size')).toBe('10');

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    expect((await resultat).results).toEqual([]);
  });

  it('crée avec uniquement les champs autorisés et normalisés', async () => {
    const resultat = firstValueFrom(
      service.creer({
        ...donnees,
        active: false,
        vendeur_id: 'vendeur-impose',
        image: 'image-imposee',
      } as typeof donnees),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual(corpsAttendu);

    requete.flush({
      id,
      ...corpsAttendu,
      active: true,
    });

    expect((await resultat).active).toBe(true);
  });

  it('modifie avec PATCH sans imposer l’état actif', async () => {
    const resultat = firstValueFrom(
      service.modifier(id, {
        ...donnees,
        active: true,
      } as typeof donnees),
    );

    const requete = httpTesting.expectOne(
      `${url}${id}/`,
    );

    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual(corpsAttendu);

    requete.flush({
      id,
      ...corpsAttendu,
      active: false,
    });

    expect((await resultat).active).toBe(false);
  });

  it('transmet une erreur de nom dupliqué', async () => {
    const resultat = firstValueFrom(
      service.creer(donnees),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: {
        nom: ['Ce nom existe déjà.'],
      },
    });

    httpTesting.expectOne(url).flush(
      { nom: ['Ce nom existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await refus;
  });

  it('ne répète pas une création après une erreur réseau', async () => {
    const resultat = firstValueFrom(
      service.creer(donnees),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 0,
    });

    httpTesting
      .expectOne(url)
      .error(new ProgressEvent('error'));

    await refus;

    httpTesting.expectNone(url);
  });
});

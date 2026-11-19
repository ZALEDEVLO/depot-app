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

describe('CategoriesVendeurService — actions', () => {
  let service: CategoriesVendeurService;
  let httpTesting: HttpTestingController;

  const id = '11111111-1111-4111-8111-111111111111';
  const base = `/api/vendeur/catalogue/categories/${id}`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });

    service = TestBed.inject(CategoriesVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('active avec POST et un corps vide', async () => {
    const resultat = firstValueFrom(service.activer(id));

    const requete = httpTesting.expectOne(`${base}/activer/`);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});

    requete.flush({
      id,
      nom: 'Alimentation',
      active: true,
    });

    expect((await resultat).active).toBe(true);
  });

  it('désactive avec POST et un corps vide', async () => {
    const resultat = firstValueFrom(service.desactiver(id));

    const requete = httpTesting.expectOne(`${base}/desactiver/`);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});

    requete.flush({
      id,
      nom: 'Alimentation',
      active: false,
    });

    expect((await resultat).active).toBe(false);
  });

  it('transmet un refus métier sans répéter la requête', async () => {
    const resultat = firstValueFrom(service.desactiver(id));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: { detail: 'Opération refusée.' },
    });

    httpTesting.expectOne(`${base}/desactiver/`).flush(
      { detail: 'Opération refusée.' },
      { status: 400, statusText: 'Bad Request' },
    );

    await refus;

    httpTesting.expectNone(`${base}/desactiver/`);
  });

  it('ne répète pas une action après erreur réseau', async () => {
    const resultat = firstValueFrom(service.activer(id));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 0,
    });

    httpTesting.expectOne(`${base}/activer/`).error(
      new ProgressEvent('error'),
    );

    await refus;

    httpTesting.expectNone(`${base}/activer/`);
  });
});

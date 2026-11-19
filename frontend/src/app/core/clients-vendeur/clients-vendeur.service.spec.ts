import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { ClientsVendeurService } from './clients-vendeur.service';

describe('ClientsVendeurService', () => {
  let service: ClientsVendeurService;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/clients/';
  const id = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });

    service = TestBed.inject(ClientsVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('consulte la liste sans paramètres par défaut', async () => {
    const resultat = firstValueFrom(service.lister());
    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);

    const page = {
      count: 0,
      next: null,
      previous: null,
      results: [],
    };

    requete.flush(page);

    expect(await resultat).toEqual(page);
  });

  it('transmet recherche normalisée et pagination', async () => {
    const resultat = firstValueFrom(
      service.lister({
        search: '  Awa  ',
        page: 2,
        page_size: 10,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === url,
    );

    expect(requete.request.params.get('search')).toBe('Awa');
    expect(requete.request.params.get('page')).toBe('2');
    expect(requete.request.params.get('page_size')).toBe('10');

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await resultat;
  });

  it('omet une recherche vide', async () => {
    const resultat = firstValueFrom(
      service.lister({ search: '   ' }),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.params.has('search')).toBe(false);

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await resultat;
  });

  it('consulte le détail sans transformer les données', async () => {
    const resultat = firstValueFrom(service.obtenir(id));
    const requete = httpTesting.expectOne(`${url}${id}/`);

    expect(requete.request.method).toBe('GET');

    const client = {
      id,
      nom: 'Awa Diop',
      email: 'awa@example.com',
      telephone: '771111111',
      adresse: 'Rufisque',
      compte_actif: false,
      cree_le: '2026-11-13T16:00:00Z',
      modifie_le: '2026-11-13T17:00:00Z',
    };

    requete.flush(client);

    expect(await resultat).toEqual(client);
  });

  it('transmet un refus d’accès', async () => {
    const resultat = firstValueFrom(service.lister());

    const refus = expect(resultat).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(url).flush(
      { detail: 'Accès refusé.' },
      { status: 403, statusText: 'Forbidden' },
    );

    await refus;
  });

  it('transmet une erreur réseau sans répéter la requête', async () => {
    const resultat = firstValueFrom(service.obtenir(id));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 0,
    });

    httpTesting
      .expectOne(`${url}${id}/`)
      .error(new ProgressEvent('error'));

    await refus;

    httpTesting.expectNone(`${url}${id}/`);
  });
});

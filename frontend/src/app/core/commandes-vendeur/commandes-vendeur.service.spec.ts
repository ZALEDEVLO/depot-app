import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  CommandesVendeurService,
} from './commandes-vendeur.service';

describe('CommandesVendeurService', () => {
  let service: CommandesVendeurService;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/commandes/';
  const id = '11111111-1111-4111-8111-111111111111';

  const pageVide = {
    count: 0,
    next: null,
    previous: null,
    results: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api/',
        },
      ],
    });

    service = TestBed.inject(CommandesVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('consulte la liste sans paramètres implicites', async () => {
    const resultat = firstValueFrom(service.lister());

    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(pageVide);

    expect(await resultat).toEqual(pageVide);
  });

  it('transmet la pagination', async () => {
    const resultat = firstValueFrom(
      service.lister({ page: 2, page_size: 10 }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === url,
    );

    expect(requete.request.params.get('page')).toBe('2');
    expect(requete.request.params.get('page_size')).toBe('10');

    requete.flush(pageVide);
    await resultat;
  });

  it('transmet un filtre de statut', async () => {
    const resultat = firstValueFrom(
      service.lister({ statut: 'EN_ATTENTE' }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === url,
    );

    expect(requete.request.params.get('statut')).toBe(
      'EN_ATTENTE',
    );

    requete.flush(pageVide);
    await resultat;
  });

  it('conserve les informations du client et les montants reçus', async () => {
    const resultat = firstValueFrom(service.obtenir(id));

    const reponse = {
      id,
      total: '30000.00',
      client: {
        id: '22222222-2222-4222-8222-222222222222',
        nom: 'Client Test',
        email: 'client@example.com',
        telephone: '770000002',
      },
    };

    const requete = httpTesting.expectOne(`${url}${id}/`);

    expect(requete.request.method).toBe('GET');

    requete.flush(reponse);

    const contenu = await resultat;

    expect(contenu.client).toEqual(reponse.client);
    expect(contenu.total).toBe('30000.00');
  });

  it('transmet un refus d’accès sans le transformer en liste vide', async () => {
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

  it('transmet une erreur de détail introuvable', async () => {
    const resultat = firstValueFrom(service.obtenir(id));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 404,
    });

    httpTesting.expectOne(`${url}${id}/`).flush(
      {},
      { status: 404, statusText: 'Not Found' },
    );

    await refus;
  });
});

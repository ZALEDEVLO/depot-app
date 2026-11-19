import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  ProduitsVendeurEcritureService,
} from './produits-vendeur.ecriture.service';

describe('ProduitsVendeurEcritureService — modification', () => {
  let service: ProduitsVendeurEcritureService;
  let httpTesting: HttpTestingController;

  const id = '11111111-1111-4111-8111-111111111111';
  const url = `/api/vendeur/catalogue/produits/${id}/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });

    service = TestBed.inject(ProduitsVendeurEcritureService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('utilise PATCH et exclut les champs interdits', async () => {
    const donnees = {
      nom: ' Nouveau nom ',
      prix: '17500.50',
      description: '',
      stock: '999.000',
      stock_initial: '999.000',
      publie: true,
      archive: true,
      vendeur_id: 'autre-vendeur',
      images: [],
    };

    const resultat = firstValueFrom(
      service.modifier(id, donnees),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual({
      nom: 'Nouveau nom',
      prix: '17500.50',
      description: '',
    });

    requete.flush({
      id,
      nom: 'Nouveau nom',
      prix: '17500.50',
    });

    expect((await resultat).prix).toBe('17500.50');
  });

  it('n’ajoute pas les champs absents à une modification partielle', async () => {
    const resultat = firstValueFrom(
      service.modifier(id, { nom: 'Nom modifié' }),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.body).toEqual({
      nom: 'Nom modifié',
    });

    requete.flush({ id, nom: 'Nom modifié' });

    expect((await resultat).nom).toBe('Nom modifié');
  });

  it('transmet les erreurs de validation', async () => {
    const resultat = firstValueFrom(
      service.modifier(id, { reference: 'REF-DUPLIQUEE' }),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: {
        reference: ['Cette référence existe déjà.'],
      },
    });

    httpTesting.expectOne(url).flush(
      { reference: ['Cette référence existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await refus;
  });

  it('ne répète pas une modification après une erreur réseau', async () => {
    const resultat = firstValueFrom(
      service.modifier(id, { nom: 'Nom modifié' }),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 0,
    });

    httpTesting.expectOne(url).error(
      new ProgressEvent('error'),
    );

    await refus;

    httpTesting.expectNone(url);
  });
});

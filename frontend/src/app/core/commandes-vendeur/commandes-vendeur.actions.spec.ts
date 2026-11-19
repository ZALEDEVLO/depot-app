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

describe('Actions du service commandes vendeur', () => {
  let service: CommandesVendeurService;
  let httpTesting: HttpTestingController;

  const id = '11111111-1111-4111-8111-111111111111';
  const url = `/api/vendeur/commandes/${id}/`;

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

    service = TestBed.inject(CommandesVendeurService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('confirme avec un POST sans montant ni statut imposé', async () => {
    const resultat = firstValueFrom(
      service.confirmer(id),
    );

    const requete = httpTesting.expectOne(
      `${url}confirmer/`,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});

    requete.flush({ id, statut: 'CONFIRMEE' });

    expect((await resultat).statut).toBe('CONFIRMEE');
  });

  it('refuse en envoyant uniquement le motif', async () => {
    const resultat = firstValueFrom(
      service.refuser(id, 'Produit indisponible.'),
    );

    const requete = httpTesting.expectOne(
      `${url}refuser/`,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      motif: 'Produit indisponible.',
    });

    requete.flush({
      id,
      statut: 'REFUSEE',
      motif_refus_annulation: 'Produit indisponible.',
    });

    expect((await resultat).statut).toBe('REFUSEE');
  });

  it('transmet une erreur métier de confirmation', async () => {
    const resultat = firstValueFrom(
      service.confirmer(id),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: {
        stock: ['Stock insuffisant.'],
      },
    });

    httpTesting.expectOne(`${url}confirmer/`).flush(
      { stock: ['Stock insuffisant.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await refus;
  });

  it('ne répète pas une action après une erreur réseau', async () => {
    const resultat = firstValueFrom(
      service.refuser(id, 'Commande impossible à traiter.'),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 0,
    });

    httpTesting
      .expectOne(`${url}refuser/`)
      .error(new ProgressEvent('error'));

    await refus;

    httpTesting.expectNone(`${url}refuser/`);
  });
});

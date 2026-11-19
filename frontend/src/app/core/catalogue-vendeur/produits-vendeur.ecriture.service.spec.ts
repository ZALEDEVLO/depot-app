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

describe('ProduitsVendeurEcritureService', () => {
  let service: ProduitsVendeurEcritureService;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/catalogue/produits/';

  const donnees = {
    categorie_id: '11111111-1111-4111-8111-111111111111',
    reference: ' RIZ-NEW-001 ',
    nom: ' Sac de riz ',
    description: ' Produit test ',
    prix: '15000.00',
    unite_vente: ' sac ',
    quantite_minimale: '1.000',
    pas_quantite: '0.500',
    seuil_alerte_stock: '2.000',
    stock_initial: '10.000',
  };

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

  it('crée uniquement avec les champs autorisés sans convertir les décimaux', async () => {
    const donneesEtendues = {
      ...donnees,
      publie: true,
      archive: true,
      stock: '9999.000',
      vendeur_id: 'vendeur-impose',
    };

    const resultat = firstValueFrom(
      service.creer(donneesEtendues),
    );

    const requete = httpTesting.expectOne(url);

    expect(requete.request.method).toBe('POST');

    expect(requete.request.body).toEqual({
      ...donnees,
      reference: 'RIZ-NEW-001',
      nom: 'Sac de riz',
      description: 'Produit test',
      unite_vente: 'sac',
    });

    requete.flush({
      id: 'produit-cree',
      prix: '15000.00',
      stock: '10.000',
      publie: false,
      archive: false,
    });

    const produit = await resultat;

    expect(produit.prix).toBe('15000.00');
    expect(produit.stock).toBe('10.000');
    expect(produit.publie).toBe(false);
  });

  it('transmet une référence dupliquée', async () => {
    const resultat = firstValueFrom(service.creer(donnees));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: { reference: ['Cette référence existe déjà.'] },
    });

    httpTesting.expectOne(url).flush(
      { reference: ['Cette référence existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await refus;
  });

  it('transmet un refus d’accès', async () => {
    const resultat = firstValueFrom(service.creer(donnees));

    const refus = expect(resultat).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(url).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await refus;
  });

  it('ne répète pas une création après une erreur réseau', async () => {
    const resultat = firstValueFrom(service.creer(donnees));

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

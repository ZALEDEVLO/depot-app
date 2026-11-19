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
import { Panier } from './panier.models';
import { PanierService } from './panier.service';

describe('PanierService', () => {
  let service: PanierService;
  let httpTesting: HttpTestingController;

  const urlPanier = '/api/panier/';
  const urlAjout = '/api/panier/lignes/';

  const panierId =
    '11111111-1111-4111-8111-111111111111';

  const ligneId =
    '22222222-2222-4222-8222-222222222222';

  const produitId =
    '33333333-3333-4333-8333-333333333333';

  const urlLigne = `${urlAjout}${ligneId}/`;

  const panierVide: Panier = {
    panier_id: panierId,
    nombre_lignes: 0,
    articles: [],
    total: '0.00',
    peut_commander: false,
  };

  const panierRempli: Panier = {
    panier_id: panierId,
    nombre_lignes: 1,
    articles: [
      {
        ligne_id: ligneId,
        produit_id: produitId,
        reference: 'RIZ-001',
        nom: 'Sac de riz',
        unite_vente: 'sac',
        quantite: '2.000',
        prix_unitaire: '15000.00',
        total_ligne: '30000.00',
        disponible: true,
      },
    ],
    total: '30000.00',
    peut_commander: true,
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

    service = TestBed.inject(PanierService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('consulte un panier vide', async () => {
    const resultat = firstValueFrom(
      service.consulter(),
    );

    const requete = httpTesting.expectOne(
      urlPanier,
    );

    expect(requete.request.method).toBe('GET');
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(panierVide);

    expect(await resultat).toEqual(panierVide);
  });

  it('conserve les quantités et les montants décimaux reçus', async () => {
    const resultat = firstValueFrom(
      service.consulter(),
    );

    httpTesting
      .expectOne(urlPanier)
      .flush(panierRempli);

    const reponse = await resultat;

    expect(reponse.nombre_lignes).toBe(1);
    expect(reponse.articles[0].quantite).toBe('2.000');
    expect(reponse.articles[0].prix_unitaire).toBe(
      '15000.00',
    );
    expect(reponse.articles[0].total_ligne).toBe(
      '30000.00',
    );
    expect(reponse.total).toBe('30000.00');
    expect(reponse.peut_commander).toBe(true);
  });

  it('ajoute un produit avec uniquement son identifiant et sa quantité', async () => {
    const donnees = {
      produit_id: produitId,
      quantite: '2.000',
      prix_unitaire: '1.00',
      total: '1.00',
      client_id: 'client-impose',
    };

    const resultat = firstValueFrom(
      service.ajouterProduit(donnees),
    );

    const requete = httpTesting.expectOne(
      urlAjout,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      produit_id: produitId,
      quantite: '2.000',
    });

    requete.flush(panierRempli);

    expect(await resultat).toEqual(panierRempli);

    httpTesting.expectNone(urlPanier);
  });

  it('modifie une quantité et retourne le panier actualisé', async () => {
    const resultat = firstValueFrom(
      service.modifierQuantite(
        ligneId,
        { quantite: '3.000' },
      ),
    );

    const requete = httpTesting.expectOne(
      urlLigne,
    );

    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual({
      quantite: '3.000',
    });

    const panierModifie: Panier = {
      ...panierRempli,
      articles: [
        {
          ...panierRempli.articles[0],
          quantite: '3.000',
          total_ligne: '45000.00',
        },
      ],
      total: '45000.00',
    };

    requete.flush(panierModifie);

    expect(await resultat).toEqual(panierModifie);

    httpTesting.expectNone(urlPanier);
  });

  it('retire une ligne et retourne le panier reçu', async () => {
    const resultat = firstValueFrom(
      service.retirerLigne(ligneId),
    );

    const requete = httpTesting.expectOne(
      urlLigne,
    );

    expect(requete.request.method).toBe('DELETE');
    expect(requete.request.body).toBeNull();

    requete.flush(panierVide);

    expect(await resultat).toEqual(panierVide);

    httpTesting.expectNone(urlPanier);
  });

  it('vide le panier avec une requête DELETE', async () => {
    const resultat = firstValueFrom(
      service.vider(),
    );

    const requete = httpTesting.expectOne(
      urlPanier,
    );

    expect(requete.request.method).toBe('DELETE');
    expect(requete.request.body).toBeNull();

    requete.flush(panierVide);

    expect(await resultat).toEqual(panierVide);
  });

  it('transmet les erreurs métier de quantité', async () => {
    const resultat = firstValueFrom(
      service.ajouterProduit({
        produit_id: produitId,
        quantite: '0',
      }),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: {
        quantite: ['Quantité invalide.'],
      },
    });

    httpTesting.expectOne(urlAjout).flush(
      {
        quantite: ['Quantité invalide.'],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await refus;
  });

  it('transmet un refus d’accès au panier', async () => {
    const resultat = firstValueFrom(
      service.consulter(),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(urlPanier).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await refus;
  });

  it('transmet une erreur de ligne introuvable', async () => {
    const resultat = firstValueFrom(
      service.modifierQuantite(
        ligneId,
        { quantite: '3.000' },
      ),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 404,
    });

    httpTesting.expectOne(urlLigne).flush(
      { detail: 'Ligne introuvable.' },
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await refus;
  });

  it('transmet une erreur réseau sans répéter l’ajout', async () => {
    const resultat = firstValueFrom(
      service.ajouterProduit({
        produit_id: produitId,
        quantite: '2.000',
      }),
    );

    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    httpTesting
      .expectOne(urlAjout)
      .error(new ProgressEvent('error'));

    await refus;

    httpTesting.expectNone(urlAjout);
  });
});

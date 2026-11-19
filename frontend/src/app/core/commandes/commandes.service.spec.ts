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
  Commande,
  PageCommandes,
} from './commandes.models';
import { CommandesService } from './commandes.service';

describe('CommandesService', () => {
  let service: CommandesService;
  let httpTesting: HttpTestingController;

  const urlCommandes = '/api/commandes/';

  const commandeId =
    '11111111-1111-4111-8111-111111111111';

  const urlDetail =
    `${urlCommandes}${commandeId}/`;

  const urlAnnulation =
    `${urlDetail}annuler/`;

  const coordonnees = {
    nom_destinataire: 'Zale',
    telephone_contact: '771250585',
    commentaire_client: 'Retrait au dépôt.',
  };

  const commande: Commande = {
    id: commandeId,
    numero_commande: 'CMD-DEMO-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',

    nom_destinataire: 'Zale',
    telephone_contact: '771250585',
    adresse_livraison: '',

    commentaire_client: 'Retrait au dépôt.',
    motif_refus_annulation: '',

    sous_total: '30000.00',
    frais_livraison: '0.00',
    total: '30000.00',

    date_commande: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',

    articles: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        produit_id: '33333333-3333-4333-8333-333333333333',
        reference_produit: 'DEMO-LOCAL-RIZ-001',
        nom_produit: 'Sac de riz — démonstration',
        unite_vente: 'sac',
        quantite: '2.000',
        prix_unitaire: '15000.00',
        total_ligne: '30000.00',
      },
    ],
  };

  const pageCommandes: PageCommandes = {
    count: 1,
    next: null,
    previous: null,
    results: [commande],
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

    service = TestBed.inject(CommandesService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('consulte une liste de commandes vide', async () => {
    const resultat = firstValueFrom(
      service.lister(),
    );

    const requete = httpTesting.expectOne(
      urlCommandes,
    );

    expect(requete.request.method).toBe('GET');
    expect(requete.request.params.keys()).toEqual([]);
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    const pageVide: PageCommandes = {
      count: 0,
      next: null,
      previous: null,
      results: [],
    };

    requete.flush(pageVide);

    expect(await resultat).toEqual(pageVide);
  });

  it('transmet les paramètres de pagination', async () => {
    const resultat = firstValueFrom(
      service.lister({
        page: 2,
        page_size: 10,
      }),
    );

    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlCommandes,
    );

    expect(requete.request.method).toBe('GET');
    expect(
      requete.request.params.get('page'),
    ).toBe('2');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('10');

    requete.flush(pageCommandes);

    expect(await resultat).toEqual(pageCommandes);
  });

  it('charge le détail sans convertir les montants ou les dates', async () => {
    const resultat = firstValueFrom(
      service.obtenir(commandeId),
    );

    const requete = httpTesting.expectOne(
      urlDetail,
    );

    expect(requete.request.method).toBe('GET');

    requete.flush(commande);

    const reponse = await resultat;

    expect(reponse).toEqual(commande);
    expect(reponse.total).toBe('30000.00');
    expect(reponse.articles[0].quantite).toBe('2.000');
    expect(reponse.articles[0].prix_unitaire).toBe(
      '15000.00',
    );
    expect(reponse.date_commande).toBe(
      '2026-11-13T16:00:00Z',
    );
  });

  it('crée une commande depuis le panier avec les coordonnées', async () => {
    const resultat = firstValueFrom(
      service.creerDepuisPanier(coordonnees),
    );

    const requete = httpTesting.expectOne(
      urlCommandes,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual(coordonnees);

    requete.flush(
      commande,
      {
        status: 201,
        statusText: 'Created',
      },
    );

    expect(await resultat).toEqual(commande);
  });

  it('n’envoie pas les champs sensibles présents dans l’objet fourni', async () => {
    const donnees = {
      ...coordonnees,
      statut: 'CONFIRMEE',
      total: '1.00',
      sous_total: '1.00',
      frais_livraison: '999.00',
      mode_reception: 'LIVRAISON',
      client_id: 'client-impose',
      vendeur_id: 'vendeur-impose',
      articles: [],
    };

    const resultat = firstValueFrom(
      service.creerDepuisPanier(donnees),
    );

    const requete = httpTesting.expectOne(
      urlCommandes,
    );

    expect(requete.request.body).toEqual(coordonnees);

    requete.flush(commande);

    await resultat;
  });

  it('envoie un commentaire vide lorsqu’il est absent', async () => {
    const resultat = firstValueFrom(
      service.creerDepuisPanier({
        nom_destinataire: 'Zale',
        telephone_contact: '771250585',
      }),
    );

    const requete = httpTesting.expectOne(
      urlCommandes,
    );

    expect(requete.request.body).toEqual({
      nom_destinataire: 'Zale',
      telephone_contact: '771250585',
      commentaire_client: '',
    });

    requete.flush(commande);

    await resultat;
  });

  it('demande une annulation avec un motif', async () => {
    const resultat = firstValueFrom(
      service.annuler(
        commandeId,
        { motif: 'Changement de programme.' },
      ),
    );

    const requete = httpTesting.expectOne(
      urlAnnulation,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      motif: 'Changement de programme.',
    });

    requete.flush({
      ...commande,
      statut: 'ANNULEE',
      motif_refus_annulation: 'Changement de programme.',
    });

    const reponse = await resultat;

    expect(reponse.statut).toBe('ANNULEE');
    expect(reponse.motif_refus_annulation).toBe(
      'Changement de programme.',
    );
  });

  it('permet une demande d’annulation sans motif', async () => {
    const resultat = firstValueFrom(
      service.annuler(commandeId),
    );

    const requete = httpTesting.expectOne(
      urlAnnulation,
    );

    expect(requete.request.body).toEqual({
      motif: '',
    });

    requete.flush({
      ...commande,
      statut: 'ANNULEE',
    });

    expect((await resultat).statut).toBe('ANNULEE');
  });

  it('transmet le refus de création pour un panier vide', async () => {
    const resultat = firstValueFrom(
      service.creerDepuisPanier(coordonnees),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 400,
      error: {
        panier: ['Le panier est vide.'],
      },
    });

    httpTesting.expectOne(urlCommandes).flush(
      {
        panier: ['Le panier est vide.'],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await refus;
  });

  it('transmet un refus d’accès', async () => {
    const resultat = firstValueFrom(
      service.lister(),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 403,
    });

    httpTesting.expectOne(urlCommandes).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await refus;
  });

  it('transmet une erreur de commande introuvable', async () => {
    const resultat = firstValueFrom(
      service.obtenir(commandeId),
    );

    const refus = expect(resultat).rejects.toMatchObject({
      status: 404,
    });

    httpTesting.expectOne(urlDetail).flush(
      { detail: 'Commande introuvable.' },
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await refus;
  });

  it('ne répète pas une création après une erreur réseau', async () => {
    const resultat = firstValueFrom(
      service.creerDepuisPanier(coordonnees),
    );

    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    httpTesting
      .expectOne(urlCommandes)
      .error(new ProgressEvent('error'));

    await refus;

    httpTesting.expectNone(urlCommandes);
  });
});

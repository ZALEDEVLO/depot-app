import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../../core/config/api.config';
import { Commande } from '../../../core/commandes/commandes.models';
import { Panier } from '../../../core/panier/panier.models';

import { CreationCommandePage } from './creation-commande';

describe('CreationCommandePage', () => {
  let fixture: ComponentFixture<CreationCommandePage>;
  let composant: CreationCommandePage;
  let httpTesting: HttpTestingController;

  const urlPanier = '/api/panier/';
  const urlCommandes = '/api/commandes/';

  const panier: Panier = {
    panier_id: '11111111-1111-4111-8111-111111111111',
    nombre_lignes: 1,
    articles: [
      {
        ligne_id: '22222222-2222-4222-8222-222222222222',
        produit_id: '33333333-3333-4333-8333-333333333333',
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

  const commande: Commande = {
    id: '44444444-4444-4444-8444-444444444444',
    numero_commande: 'CMD-TEST-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Zale',
    telephone_contact: '771250585',
    adresse_livraison: '',
    commentaire_client: 'Retrait demain.',
    motif_refus_annulation: '',
    sous_total: '30000.00',
    frais_livraison: '0.00',
    total: '30000.00',
    date_commande: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
    articles: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreationCommandePage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(CreationCommandePage);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function charger(
    contenu: Panier = panier,
  ): Promise<void> {
    httpTesting.expectOne(urlPanier).flush(contenu);
    await fixture.whenStable();
  }

  function preparer(): void {
    composant.formulaire.setValue({
      nom_destinataire: '  Zale  ',
      telephone_contact: '  771250585  ',
      commentaire_client: '  Retrait demain.  ',
    });

    composant.preparer();
  }

  async function rendreResultatIncertain(): Promise<void> {
    await charger();
    preparer();
    composant.confirmer();

    httpTesting
      .expectOne(urlCommandes)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();
  }

  it('affiche le chargement et le récapitulatif', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement du récapitulatif',
    );

    await charger();

    expect(element().textContent).toContain('Sac de riz');
    expect(element().textContent).toContain('30000.00');
    expect(element().textContent).toContain(
      'retrait au dépôt',
    );
  });

  it('interdit la création avec un panier vide', async () => {
    await charger({
      ...panier,
      nombre_lignes: 0,
      articles: [],
      total: '0.00',
      peut_commander: false,
    });

    preparer();
    composant.confirmer();

    expect(element().textContent).toContain(
      'Votre panier est vide',
    );
    expect(composant.confirmation()).toBeNull();

    httpTesting.expectNone(urlCommandes);
  });

  it('interdit la création d’un panier non commandable', async () => {
    await charger({
      ...panier,
      peut_commander: false,
    });

    preparer();
    composant.confirmer();

    expect(element().textContent).toContain(
      'Ce panier ne peut pas être commandé',
    );

    httpTesting.expectNone(urlCommandes);
  });

  it('valide les coordonnées avant de proposer la confirmation', async () => {
    await charger();

    composant.preparer();

    await fixture.whenStable();

    expect(composant.formulaire.invalid).toBe(true);
    expect(composant.confirmation()).toBeNull();
    expect(element().textContent).toContain(
      'Saisissez un nom',
    );

    httpTesting.expectNone(urlCommandes);
  });

  it('prépare les coordonnées normalisées sans envoyer de commande', async () => {
    await charger();
    preparer();

    expect(composant.confirmation()).toEqual({
      nom_destinataire: 'Zale',
      telephone_contact: '771250585',
      commentaire_client: 'Retrait demain.',
    });

    httpTesting.expectNone(urlCommandes);
  });

  it('permet de revenir à la modification des coordonnées', async () => {
    await charger();
    preparer();

    composant.annulerConfirmation();
    composant.confirmer();

    expect(composant.confirmation()).toBeNull();

    httpTesting.expectNone(urlCommandes);
  });

  it('crée la commande après confirmation et affiche la réponse', async () => {
    await charger();
    preparer();

    composant.confirmer();

    const requete = httpTesting.expectOne(urlCommandes);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      nom_destinataire: 'Zale',
      telephone_contact: '771250585',
      commentaire_client: 'Retrait demain.',
    });

    requete.flush(
      commande,
      {
        status: 201,
        statusText: 'Created',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Commande enregistrée',
    );
    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
    expect(element().textContent).toContain('30000.00');
    expect(composant.envoi()).toBe(false);

    httpTesting.expectNone(urlPanier);
  });

  it('empêche les doubles envois pendant la création', async () => {
    await charger();
    preparer();

    composant.confirmer();
    composant.confirmer();
    composant.preparer();
    composant.confirmer();

    const requete = httpTesting.expectOne(urlCommandes);

    expect(composant.envoi()).toBe(true);

    requete.flush(commande);

    await fixture.whenStable();

    httpTesting.expectNone(urlCommandes);
  });

  it('ne permet pas un nouvel envoi après une réussite', async () => {
    await charger();
    preparer();
    composant.confirmer();

    httpTesting.expectOne(urlCommandes).flush(commande);

    await fixture.whenStable();

    composant.preparer();
    composant.confirmer();
    composant.actualiserPanier();

    httpTesting.expectNone(urlCommandes);
    httpTesting.expectNone(urlPanier);
  });

  it('affiche un refus métier et exige de recharger le panier', async () => {
    await charger();
    preparer();
    composant.confirmer();

    httpTesting.expectOne(urlCommandes).flush(
      { panier: ['Le panier a changé.'] },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Le panier a changé.',
    );
    expect(composant.panier()).toBeNull();
    expect(composant.resultatIncertain()).toBe(false);
    expect(
      composant.formulaire.controls.nom_destinataire.value,
    ).toBe('Zale');

    composant.actualiserPanier();
    await charger();

    expect(composant.erreur()).toBe('');
  });

  it('bloque un nouvel envoi après une erreur réseau', async () => {
    await rendreResultatIncertain();

    expect(composant.resultatIncertain()).toBe(true);
    expect(element().textContent).toContain(
      'La commande a peut-être été enregistrée.',
    );

    composant.preparer();
    composant.confirmer();
    composant.actualiserPanier();

    httpTesting.expectNone(urlCommandes);
    httpTesting.expectNone(urlPanier);
  });

  it('consulte les commandes après un résultat incertain sans débloquer l’envoi', async () => {
    await rendreResultatIncertain();

    composant.verifierCommandes();

    const requete = httpTesting.expectOne(
      (demande) =>
        demande.url === urlCommandes &&
        demande.method === 'GET',
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('1');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('20');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [commande],
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
    expect(composant.resultatIncertain()).toBe(true);

    composant.preparer();
    composant.confirmer();

    httpTesting.expectNone(urlCommandes);
  });

  it('affiche une erreur si la vérification des commandes échoue', async () => {
    await rendreResultatIncertain();

    composant.verifierCommandes();

    httpTesting.expectOne(
      (demande) =>
        demande.url === urlCommandes &&
        demande.method === 'GET',
    ).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Impossible de consulter vos dernières commandes.',
    );
    expect(composant.resultatIncertain()).toBe(true);
    expect(composant.verification()).toBe(false);
  });

  it('permet de relancer un chargement initial échoué', async () => {
    httpTesting.expectOne(urlPanier).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    expect(composant.erreur()).not.toBe('');

    composant.actualiserPanier();

    await charger();

    expect(composant.erreur()).toBe('');
    expect(element().textContent).toContain('Sac de riz');
  });
});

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
import {
  Commande,
} from '../../../core/commandes/commandes.models';

import { MesCommandes } from './mes-commandes';

describe('MesCommandes', () => {
  let fixture: ComponentFixture<MesCommandes>;
  let composant: MesCommandes;
  let httpTesting: HttpTestingController;

  const urlCommandes = '/api/commandes/';

  const commande: Commande = {
    id: '11111111-1111-4111-8111-111111111111',
    numero_commande: 'CMD-TEST-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Zale',
    telephone_contact: '771250585',
    adresse_livraison: '',
    commentaire_client: '',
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
      imports: [MesCommandes],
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

    fixture = TestBed.createComponent(MesCommandes);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function requetePage(numero: number) {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === urlCommandes &&
        demande.params.get('page') === String(numero),
    );
  }

  async function chargerPremierePage(
    avecSuite = false,
  ): Promise<void> {
    const requete = requetePage(1);

    expect(requete.request.method).toBe('GET');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('10');

    requete.flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite
        ? '/api/commandes/?page=2'
        : null,
      previous: null,
      results: [commande],
    });

    await fixture.whenStable();
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement de vos commandes',
    );

    await chargerPremierePage();

    expect(composant.chargement()).toBe(false);
  });

  it('affiche le numéro, le statut et le total', async () => {
    await chargerPremierePage();

    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
    expect(element().textContent).toContain(
      'En attente',
    );
    expect(element().textContent).toContain(
      'Retrait au dépôt',
    );
    expect(element().textContent).toContain(
      '30000.00',
    );
  });

  it('affiche une liste vide sans erreur', async () => {
    requetePage(1).flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Aucune commande à afficher',
    );
    expect(composant.erreur()).toBe('');
    expect(element().querySelectorAll('article')).toHaveLength(0);
  });

  it('charge la page suivante', async () => {
    await chargerPremierePage(true);

    composant.suivante();

    requetePage(2).flush({
      count: 11,
      next: null,
      previous: '/api/commandes/?page=1',
      results: [
        {
          ...commande,
          id: '22222222-2222-4222-8222-222222222222',
          numero_commande: 'CMD-TEST-002',
          statut: 'CONFIRMEE',
        },
      ],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(2);
    expect(element().textContent).toContain(
      'CMD-TEST-002',
    );
    expect(element().textContent).toContain(
      'Confirmée',
    );
  });

  it('revient à la page précédente', async () => {
    await chargerPremierePage(true);

    composant.suivante();

    requetePage(2).flush({
      count: 11,
      next: null,
      previous: '/api/commandes/?page=1',
      results: [commande],
    });

    composant.precedente();

    await chargerPremierePage(true);

    expect(composant.pageCourante()).toBe(1);
  });

  it('ne demande pas de page inexistante depuis les boutons', async () => {
    await chargerPremierePage();

    composant.precedente();
    composant.suivante();

    httpTesting.expectNone(
      (demande) => demande.url === urlCommandes,
    );

    expect(composant.pageCourante()).toBe(1);
  });

  it('affiche un refus d’accès et non une liste vide', async () => {
    requetePage(1).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Accès aux commandes refusé.',
    );
    expect(element().textContent).not.toContain(
      'Aucune commande à afficher',
    );
  });

  it('affiche une erreur réseau', async () => {
    requetePage(1).error(
      new ProgressEvent('error'),
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Impossible de joindre le serveur.',
    );
    expect(composant.chargement()).toBe(false);
  });

  it('permet de réessayer après une erreur serveur', async () => {
    requetePage(1).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    expect(composant.erreur()).not.toBe('');

    composant.reessayer();

    await chargerPremierePage();

    expect(composant.erreur()).toBe('');
    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
  });

  it('actualise depuis la première page', async () => {
    await chargerPremierePage(true);

    composant.suivante();

    requetePage(2).flush({
      count: 11,
      next: null,
      previous: '/api/commandes/?page=1',
      results: [commande],
    });

    composant.actualiser();

    await chargerPremierePage(true);

    expect(composant.pageCourante()).toBe(1);
  });

  it('signale une page qui n’existe plus', async () => {
    await chargerPremierePage(true);

    composant.suivante();

    requetePage(2).flush(
      { detail: 'Page invalide.' },
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Cette page de commandes n’est plus disponible.',
    );

    composant.actualiser();

    await chargerPremierePage();

    expect(composant.pageCourante()).toBe(1);
  });

  it('empêche les chargements simultanés', async () => {
    composant.actualiser();
    composant.reessayer();
    composant.suivante();
    composant.precedente();

    await chargerPremierePage();

    httpTesting.expectNone(
      (demande) => demande.url === urlCommandes,
    );
  });
});

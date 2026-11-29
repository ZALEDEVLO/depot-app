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

import {
  API_BASE_URL,
} from '../../../core/config/api.config';
import {
  CommandeVendeur,
} from '../../../core/commandes-vendeur/commandes-vendeur.models';

import { CommandesRecues } from './commandes-recues';

describe('CommandesRecues', () => {
  let fixture: ComponentFixture<CommandesRecues>;
  let composant: CommandesRecues;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/commandes/';

  const commande: CommandeVendeur = {
    id: '11111111-1111-4111-8111-111111111111',
    numero_commande: 'CMD-VENDEUR-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Destinataire Test',
    telephone_contact: '770000003',
    adresse_livraison: '',
    commentaire_client: '',
    motif_refus_annulation: '',
    sous_total: '30000.00',
    frais_livraison: '0.00',
    total: '30000.00',
    date_commande: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
    articles: [],
    client: {
      id: '22222222-2222-4222-8222-222222222222',
      nom: 'Client Test',
      email: 'client@example.com',
      telephone: '770000002',
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommandesRecues],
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

    fixture = TestBed.createComponent(CommandesRecues);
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
        demande.url === url &&
        demande.params.get('page') === String(numero),
    );
  }

  async function premierePage(
    avecSuite = false,
  ): Promise<void> {
    const requete = requetePage(1);

    expect(
      requete.request.params.get('page_size'),
    ).toBe('10');

    requete.flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite ? `${url}?page=2` : null,
      previous: null,
      results: [commande],
    });

    await fixture.whenStable();
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement des commandes reçues',
    );

    await premierePage();
  });

  it('distingue le client du destinataire et affiche le montant', async () => {
    await premierePage();

    const texte = element().textContent;

    expect(texte).toContain('CMD-VENDEUR-001');
    expect(texte).toContain('Client Test');
    expect(texte).toContain('Destinataire Test');
    expect(texte).toContain('client@example.com');
    expect(texte).toContain('770000002');
    expect(texte).toContain('770000003');
    expect(texte).toContain('30\u00a0000 FCFA');
    expect(texte).toContain('En attente');
    expect(texte).toContain('13/11/2026');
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
      'Aucune commande ne correspond au filtre appliqué.',
    );

    expect(composant.erreur()).toBe('');
  });

  it('applique le filtre en revenant à la première page', async () => {
    await premierePage(true);

    composant.suivante();

    requetePage(2).flush({
      count: 11,
      next: null,
      previous: `${url}?page=1`,
      results: [commande],
    });

    composant.filtre.setValue('CONFIRMEE');
    composant.appliquerFiltre();

    const requete = requetePage(1);

    expect(
      requete.request.params.get('statut'),
    ).toBe('CONFIRMEE');

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(1);

    expect(
      composant.statutApplique(),
    ).toBe('CONFIRMEE');
  });

  it('conserve le filtre appliqué pendant la pagination', async () => {
    await premierePage();

    composant.filtre.setValue('EN_ATTENTE');
    composant.appliquerFiltre();

    await premierePage(true);

    composant.suivante();

    const requete = requetePage(2);

    expect(
      requete.request.params.get('statut'),
    ).toBe('EN_ATTENTE');

    requete.flush({
      count: 11,
      next: null,
      previous: `${url}?page=1`,
      results: [commande],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(2);
  });

  it('revient à la page précédente', async () => {
    await premierePage(true);

    composant.suivante();

    requetePage(2).flush({
      count: 11,
      next: null,
      previous: `${url}?page=1`,
      results: [commande],
    });

    composant.precedente();

    await premierePage(true);

    expect(composant.pageCourante()).toBe(1);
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

    await premierePage();

    expect(composant.erreur()).toBe('');
  });

  it('affiche un refus d’accès et non une liste vide', async () => {
    requetePage(1).flush(
      {},
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Accès refusé.',
    );

    expect(element().textContent).not.toContain(
      'Aucune commande ne correspond',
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

  it('empêche les demandes simultanées et les pages inexistantes', async () => {
    composant.actualiser();
    composant.reessayer();
    composant.appliquerFiltre();
    composant.suivante();
    composant.precedente();

    await premierePage();

    composant.suivante();
    composant.precedente();

    httpTesting.expectNone(
      (demande) => demande.url === url,
    );
  });

  it('intercepte la soumission native et applique le filtre sans navigation', async () => {
    await premierePage();

    const select =
      element().querySelector<HTMLSelectElement>(
        '#statut-commandes',
      );

    expect(select).not.toBeNull();

    select!.value = 'ANNULEE';

    select!.dispatchEvent(
      new Event('change', {
        bubbles: true,
      }),
    );

    const formulaire =
      element().querySelector<HTMLFormElement>(
        'form.filtres',
      );

    expect(formulaire).not.toBeNull();

    const soumission = new Event('submit', {
      bubbles: true,
      cancelable: true,
    });

    formulaire!.dispatchEvent(soumission);

    expect(
      soumission.defaultPrevented,
    ).toBe(true);

    expect(
      composant.statutApplique(),
    ).toBe('ANNULEE');

    const requete = requetePage(1);

    expect(
      requete.request.params.get('statut'),
    ).toBe('ANNULEE');

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
  });
});

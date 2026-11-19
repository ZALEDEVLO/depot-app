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
import { ClientsVendeur } from './clients-vendeur';

describe('ClientsVendeur', () => {
  let fixture: ComponentFixture<ClientsVendeur>;
  let composant: ClientsVendeur;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/clients/';

  const client = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Awa Diop',
    email: 'awa@example.com',
    telephone: '771111111',
    adresse: 'Rufisque',
    compte_actif: true,
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientsVendeur],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ClientsVendeur);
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

  async function charger(numero = 1, avecSuite = false) {
    const requete = requetePage(numero);

    expect(requete.request.params.get('page_size')).toBe('10');

    requete.flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite ? `${url}?page=${numero + 1}` : null,
      previous: numero > 1 ? `${url}?page=${numero - 1}` : null,
      results: [client],
    });

    await fixture.whenStable();
  }

  it('affiche le chargement puis les clients et leur lien', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain('Chargement des clients');

    await charger();

    expect(element().textContent).toContain('Awa Diop');
    expect(element().textContent).toContain('Actif');

    expect(
      element().querySelector(
        `a[href="/vendeur/clients/${client.id}"]`,
      ),
    ).not.toBeNull();
  });

  it('applique une recherche en revenant à la première page', async () => {
    await charger(1, true);

    composant.suivante();
    await charger(2);

    composant.recherche.setValue('  Awa  ');
    composant.appliquerRecherche();

    const requete = requetePage(1);

    expect(requete.request.params.get('search')).toBe('Awa');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [client],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(1);
    expect(composant.rechercheAppliquee()).toBe('Awa');
  });

  it('conserve la recherche appliquée pendant la pagination', async () => {
    await charger();

    composant.recherche.setValue('Awa');
    composant.appliquerRecherche();
    await charger(1, true);

    composant.recherche.setValue('Texte non appliqué');
    composant.suivante();

    const requete = requetePage(2);

    expect(requete.request.params.get('search')).toBe('Awa');

    requete.flush({
      count: 11,
      next: null,
      previous: `${url}?page=1`,
      results: [client],
    });

    await fixture.whenStable();
  });

  it('revient à la page précédente et bloque les demandes simultanées', async () => {
    composant.actualiser();
    composant.suivante();
    composant.precedente();

    await charger(1, true);

    composant.suivante();
    await charger(2);

    composant.precedente();
    await charger();

    composant.precedente();
    composant.suivante();

    expect(composant.pageCourante()).toBe(1);

    httpTesting.expectNone(
      (demande) => demande.url === url,
    );
  });

  it('efface la recherche et affiche une liste vide', async () => {
    await charger();

    composant.recherche.setValue('Awa');
    composant.appliquerRecherche();
    await charger();

    composant.effacerRecherche();

    const requete = requetePage(1);

    expect(requete.request.params.has('search')).toBe(false);

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Aucun client ne correspond',
    );
    expect(composant.rechercheAppliquee()).toBe('');
  });

  it('affiche un refus d’accès et permet de réessayer', async () => {
    requetePage(1).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Accès refusé.');
    expect(element().textContent).not.toContain(
      'Aucun client ne correspond',
    );

    composant.actualiser();
    await charger();

    expect(composant.erreur()).toBe('');
  });

  it('affiche une erreur réseau', async () => {
    requetePage(1).error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Impossible de joindre le serveur',
    );
    expect(composant.chargement()).toBe(false);
  });

  it('empêche la soumission native et applique la recherche', async () => {
    await charger();

    const champ = element().querySelector<HTMLInputElement>(
      '#recherche-clients',
    )!;

    champ.value = 'Awa';
    champ.dispatchEvent(new Event('input', { bubbles: true }));

    const soumission = new Event('submit', {
      bubbles: true,
      cancelable: true,
    });

    element().querySelector('form')!.dispatchEvent(soumission);

    expect(soumission.defaultPrevented).toBe(true);

    const requete = requetePage(1);

    expect(requete.request.params.get('search')).toBe('Awa');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [client],
    });

    await fixture.whenStable();
  });
});

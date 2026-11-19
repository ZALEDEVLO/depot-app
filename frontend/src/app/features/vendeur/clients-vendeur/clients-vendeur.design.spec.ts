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

describe('Design de la liste des clients vendeur', () => {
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

  function bouton(texte: string): HTMLButtonElement {
    const resultat = Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === texte);
    expect(resultat).toBeDefined();
    return resultat!;
  }

  it('présente un tableau sémantique avec les cinq colonnes et les données réelles', async () => {
    await charger();
    expect(element().querySelector('#titre-clients')?.textContent).toBe('Mes clients');
    expect(Array.from(element().querySelectorAll('thead th')).map((th) => th.textContent?.trim())).toEqual(['Client', 'E-mail', 'Téléphone', 'Compte utilisateur', 'Fiche']);
    expect(element().querySelector('caption')?.textContent).toContain('page 1');
    expect(element().querySelectorAll('tbody tr')).toHaveLength(1);
    const ligne = element().querySelector('tbody tr')!;
    expect(ligne.querySelector('th[scope="row"]')?.textContent).toBe(client.nom);
    expect(ligne.textContent).toContain(client.email);
    expect(ligne.textContent).toContain(client.telephone);
    expect(element().querySelector('.table-scroll[tabindex="0"]')).not.toBeNull();
  });

  it('conserve le lien de la bonne fiche et la consultation uniquement', async () => {
    await charger();
    const lien = element().querySelector(`a[href="/vendeur/clients/${client.id}"]`)!;
    expect(lien.getAttribute('aria-label')).toBe('Voir la fiche de Awa Diop');
    expect(element().querySelectorAll('tbody a')).toHaveLength(1);
    expect(element().querySelector('.badge-lecture')?.textContent).toContain('Consultation uniquement');
    expect(Array.from(element().querySelectorAll('button')).map((b) => b.textContent?.trim())).toEqual(['Rechercher', 'Effacer la recherche', 'Actualiser', 'Précédente', 'Suivante']);
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('affiche le total serveur et un statut explicite même sur une page partielle', async () => {
    requetePage(1).flush({ count: 23, next: `${url}?page=2`, previous: null, results: [{ ...client, compte_actif: false }] });
    await fixture.whenStable();
    expect(element().querySelector('.compteur')?.textContent).toContain('23 client(s)');
    expect(element().querySelectorAll('tbody tr')).toHaveLength(1);
    expect(element().querySelector('.statut-compte.inactif')?.textContent).toBe('Inactif');
    expect(bouton('Précédente').disabled).toBe(true);
    expect(bouton('Suivante').disabled).toBe(false);
  });

  it('associe le champ à son libellé et distingue saisie et recherche appliquée', async () => {
    await charger();
    expect(element().querySelector('label[for="recherche-clients"]')).not.toBeNull();
    expect(element().querySelector('#recherche-clients')?.getAttribute('aria-describedby')).toBe('aide-recherche');
    const champ = element().querySelector<HTMLInputElement>('#recherche-clients')!;
    champ.value = '  Awa  ';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element().querySelector('.recherche-appliquee')?.textContent).toContain('Tous les clients');
    httpTesting.expectNone((r) => r.url === url);
    const evenement = new Event('submit', { bubbles: true, cancelable: true });
    element().querySelector('form')!.dispatchEvent(evenement);
    expect(evenement.defaultPrevented).toBe(true);
    const requete = requetePage(1);
    expect(requete.request.params.get('search')).toBe('Awa');
    requete.flush({ count: 1, next: null, previous: null, results: [client] });
    await fixture.whenStable();
    expect(element().querySelector('.recherche-appliquee strong')?.textContent).toBe('Awa');
    expect(element().querySelector<HTMLInputElement>('#recherche-clients')?.value).toBe('Awa');
  });

  it('conserve la recherche appliquée via les boutons de pagination', async () => {
    await charger();
    composant.recherche.setValue('Awa');
    composant.appliquerRecherche();
    await charger(1, true);
    composant.recherche.setValue('Brouillon non appliqué');
    bouton('Suivante').click();
    const requete = requetePage(2);
    expect(requete.request.params.get('search')).toBe('Awa');
    requete.flush({ count: 11, next: null, previous: `${url}?page=1`, results: [client] });
    await fixture.whenStable();
    expect(element().querySelector('.page-courante')?.textContent).toContain('Page 2');
    expect(bouton('Suivante').disabled).toBe(true);
    bouton('Précédente').click();
    const retour = requetePage(1);
    expect(retour.request.params.get('search')).toBe('Awa');
    retour.flush({ count: 11, next: `${url}?page=2`, previous: null, results: [client] });
    await fixture.whenStable();
    expect(element().querySelector('.page-courante')?.textContent).toContain('Page 1');
  });

  it('désactive les commandes pendant le chargement et ne montre pas un faux état vide', async () => {
    await fixture.whenStable();
    expect(element().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain('Chargement des clients');
    for (const texte of ['Rechercher', 'Effacer la recherche', 'Actualiser']) expect(bouton(texte).disabled).toBe(true);
    expect(element().querySelector('.etat-vide')).toBeNull();
    expect(element().querySelector('table')).toBeNull();
    await charger();
    expect(bouton('Rechercher').disabled).toBe(false);
  });

  it('permet de réessayer depuis une erreur sans afficher de faux résultat vide', async () => {
    requetePage(1).flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Accès refusé.');
    expect(element().querySelector('.etat-vide')).toBeNull();
    expect(element().querySelector('table')).toBeNull();
    bouton('Réessayer').click();
    await charger();
    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(element().querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('efface la recherche depuis le bouton et garde un état vide et sa pagination cohérents', async () => {
    await charger();
    composant.recherche.setValue('Awa');
    composant.appliquerRecherche();
    await charger();
    bouton('Effacer la recherche').click();
    const requete = requetePage(1);
    expect(requete.request.params.has('search')).toBe(false);
    requete.flush({ count: 0, next: null, previous: null, results: [] });
    await fixture.whenStable();
    expect(element().querySelector('.etat-vide')?.textContent).toContain('Aucun client ne correspond');
    expect(element().querySelector('.compteur')?.textContent).toContain('0 client(s)');
    expect(element().querySelector('table')).toBeNull();
    expect(bouton('Précédente').disabled).toBe(true);
    expect(bouton('Suivante').disabled).toBe(true);
    expect(element().querySelector('.recherche-appliquee')?.textContent).toContain('Tous les clients');
    httpTesting.expectNone((r) => r.method !== 'GET');
  });
});

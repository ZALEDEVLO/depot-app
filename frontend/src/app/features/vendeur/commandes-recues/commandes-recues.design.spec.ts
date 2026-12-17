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

describe('Design des commandes reçues', () => {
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

  function bouton(libelle: string): HTMLButtonElement {
    const trouve = Array.from(element().querySelectorAll('button')).find((b) => b.textContent?.trim() === libelle);
    expect(trouve).toBeDefined();
    return trouve!;
  }

  it('affiche le total serveur et conserve les coordonnées distinctes des deux contacts', async () => {
    await premierePage(true);
    expect(element().querySelector('.compteur')?.textContent).toContain('11 commandes');
    expect(element().querySelectorAll('article.commande')).toHaveLength(1);
    const carte = element().querySelector('article.commande')!;
    for (const texte of ['Client Test', 'Destinataire Test', 'client@example.com', '770000002', '770000003', '30\u00a0000 FCFA', '13/11/2026']) {
      expect(carte.textContent).toContain(texte);
    }
    expect(carte.querySelectorAll('dl > div')).toHaveLength(9);
    expect(carte.textContent).toContain('Non payée');
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('associe un statut explicite à chaque badge et garde les modes de réception', async () => {
    requetePage(1).flush({ count: 8, next: null, previous: null, results: composant.statuts.map((statut, i) => ({
      ...commande, id: `commande-test-${i}`, numero_commande: `CMD-${i}`, statut: statut.valeur,
      mode_reception: i === 0 ? 'LIVRAISON' : 'RETRAIT_DEPOT',
    })) });
    await fixture.whenStable();
    for (const statut of composant.statuts) {
      expect(element().querySelector(`.statut[data-statut="${statut.valeur}"]`)?.textContent?.trim()).toBe(statut.libelle);
    }
    expect(element().textContent).toContain('Livraison');
    expect(element().textContent).toContain('Retrait au dépôt');
  });

  it('distingue le filtre sélectionné du filtre réellement appliqué', async () => {
    await premierePage();
    const select = element().querySelector('#statut-commandes') as HTMLSelectElement;
    select.value = 'CONFIRMEE';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(composant.statutApplique()).toBe('');
    expect(element().querySelector('.precision')?.textContent).toContain('Tous les statuts');
    httpTesting.expectNone((r) => r.url === url);
    const soumission = new Event('submit', { bubbles: true, cancelable: true });
    element().querySelector('form.filtres')!.dispatchEvent(soumission);
    expect(soumission.defaultPrevented).toBe(true);
    const requete = requetePage(1);
    expect(requete.request.params.get('statut')).toBe('CONFIRMEE');
    requete.flush({ count: 1, next: null, previous: null, results: [{ ...commande, statut: 'CONFIRMEE' }] });
    await fixture.whenStable();
    expect(element().querySelector('.precision')?.textContent).toContain('Confirmée');
  });

  it('conserve un lien de détail identifiable pour chaque commande', async () => {
    await premierePage();
    const lien = element().querySelector('a.lien-detail');
    expect(lien?.getAttribute('href')).toBe(`/vendeur/commandes/${commande.id}`);
    expect(lien?.getAttribute('aria-label')).toContain(commande.numero_commande);
    expect(lien?.textContent?.trim()).toBe('Voir le détail');
    expect(element().querySelector('a[href="/connexion"]')).not.toBeNull();
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('pilote les pages depuis les boutons sans proposer de page inexistante', async () => {
    await premierePage(true);
    expect(bouton('Précédente').disabled).toBe(true);
    bouton('Suivante').click();
    requetePage(2).flush({ count: 11, next: null, previous: `${url}?page=1`, results: [commande] });
    await fixture.whenStable();
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 2');
    expect(bouton('Suivante').disabled).toBe(true);
    bouton('Précédente').click();
    await premierePage(true);
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 1');
  });

  it('actualise la première page avec le filtre appliqué et non la sélection en attente', async () => {
    await premierePage();
    composant.filtre.setValue('EN_ATTENTE');
    composant.appliquerFiltre();
    await premierePage(true);
    composant.suivante();
    requetePage(2).flush({ count: 11, next: null, previous: `${url}?page=1`, results: [commande] });
    await fixture.whenStable();
    composant.filtre.setValue('TERMINEE');
    bouton('Actualiser la liste').click();
    const requete = requetePage(1);
    expect(requete.request.params.get('statut')).toBe('EN_ATTENTE');
    requete.flush({ count: 1, next: null, previous: null, results: [commande] });
    await fixture.whenStable();
    expect(composant.pageCourante()).toBe(1);
    expect(element().querySelector('.precision')?.textContent).toContain('En attente');
  });

  it('affiche un état vide sans carte fictive ni montant inventé', async () => {
    requetePage(1).flush({ count: 0, next: null, previous: null, results: [] });
    await fixture.whenStable();
    expect(element().querySelector('.compteur')?.textContent).toContain('0 commande');
    expect(element().querySelector('.vide')?.textContent).toContain('Aucune commande ne correspond');
    expect(element().querySelector('article.commande')).toBeNull();
    expect(bouton('Précédente').disabled).toBe(true);
    expect(bouton('Suivante').disabled).toBe(true);
  });

  it('distingue le refus d’accès et permet de réessayer depuis le bouton', async () => {
    await fixture.whenStable();
    expect(bouton('Appliquer le filtre').disabled).toBe(true);
    expect(bouton('Actualiser la liste').disabled).toBe(true);
    requetePage(1).flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Accès refusé.');
    expect(element().querySelector('.vide')).toBeNull();
    bouton('Réessayer').click();
    await premierePage();
    expect(element().querySelector('.erreur')).toBeNull();
    expect(bouton('Appliquer le filtre').disabled).toBe(false);
    httpTesting.expectNone((r) => r.method !== 'GET');
  });
});

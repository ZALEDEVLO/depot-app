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
  ProduitVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';

import { ProduitsVendeur } from './produits-vendeur';

describe('ProduitsVendeur', () => {
  let fixture: ComponentFixture<ProduitsVendeur>;
  let composant: ProduitsVendeur;
  let httpTesting: HttpTestingController;

  const base = '/api/vendeur/catalogue';

  const id =
    '11111111-1111-4111-8111-111111111111';

  const categorieId =
    '22222222-2222-4222-8222-222222222222';

  const produit: ProduitVendeur = {
    id,
    categorie_id: categorieId,
    categorie_nom: 'Alimentation',
    reference: 'RIZ-001',
    nom: 'Riz test',
    description: '',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '1.000',
    seuil_alerte_stock: '2.000',
    publie: false,
    archive: false,
    images: [],
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProduitsVendeur,
      ],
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

    httpTesting = TestBed.inject(
      HttpTestingController,
    );

    fixture = TestBed.createComponent(
      ProduitsVendeur,
    );

    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function categoriesDisponibles(): void {
    const requete = httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/categories/`,
    );

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: categorieId,
          nom: 'Alimentation',
          description: '',
          image: null,
          active: true,
          ordre_affichage: 0,
          cree_le: '2026-11-13T16:00:00Z',
          modifie_le: '2026-11-13T16:00:00Z',
        },
      ],
    });
  }

  function requetePage(numero: number) {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/produits/` &&
        demande.params.get('page') === String(numero),
    );
  }

  async function charger(
    numero = 1,
    avecSuite = false,
  ): Promise<void> {
    const requete = requetePage(numero);

    expect(
      requete.request.params.get('page_size'),
    ).toBe('10');

    requete.flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite
        ? `${base}/produits/?page=${numero + 1}`
        : null,
      previous: numero > 1
        ? `${base}/produits/?page=${numero - 1}`
        : null,
      results: [
        produit,
      ],
    });

    await fixture.whenStable();
  }

  it('affiche le chargement puis les produits et le lien détail', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement des produits',
    );

    categoriesDisponibles();

    await charger();

    const texte = element().textContent;

    expect(texte).toContain('Riz test');
    expect(texte).toContain('RIZ-001');
    expect(texte).toContain('Alimentation');
    expect(texte).toContain('15000.00');
    expect(texte).not.toContain('10.000');
    expect(composant.page()?.results[0].stock).toBe('10.000');
    expect(texte).not.toContain('Non publié');
    expect(texte).not.toContain('Non archivé');

    expect(
      element().querySelector(
        `a[href="/vendeur/produits/${id}"]`,
      ),
    ).not.toBeNull();

    expect(composant.chargement()).toBe(false);
    expect(composant.erreur()).toBe('');
  });

  it('applique recherche et catégorie en revenant à la page 1', async () => {
    categoriesDisponibles();

    await charger(1, true);

    composant.suivante();

    await charger(2);

    composant.recherche.setValue('  Riz  ');
    composant.categorie.setValue(categorieId);
    composant.appliquerFiltres();

    const requete = requetePage(1);

    expect(
      requete.request.params.get('search'),
    ).toBe('Riz');

    expect(
      requete.request.params.get('categorie'),
    ).toBe(categorieId);

    expect(
      requete.request.params.get('inclure_archives'),
    ).toBe('false');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [
        produit,
      ],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(1);

    expect(
      composant.filtresAppliques().search,
    ).toBe('Riz');

    expect(
      composant.filtresAppliques().categorie,
    ).toBe(categorieId);

    expect(
      composant.nomCategorieAppliquee(),
    ).toBe('Alimentation');
  });

  it('conserve les filtres appliqués pendant la pagination', async () => {
    categoriesDisponibles();

    await charger();

    composant.recherche.setValue('Riz');
    composant.categorie.setValue(categorieId);
    composant.appliquerFiltres();

    await charger(1, true);

    composant.recherche.setValue('Non appliqué');
    composant.categorie.setValue('');
    composant.inclureArchives.setValue(true);

    composant.suivante();

    const requete = requetePage(2);

    expect(
      requete.request.params.get('search'),
    ).toBe('Riz');

    expect(
      requete.request.params.get('categorie'),
    ).toBe(categorieId);

    expect(
      requete.request.params.get('inclure_archives'),
    ).toBe('false');

    requete.flush({
      count: 11,
      next: null,
      previous: `${base}/produits/?page=1`,
      results: [
        produit,
      ],
    });

    await fixture.whenStable();

    expect(composant.pageCourante()).toBe(2);

    composant.precedente();

    await charger();

    expect(composant.pageCourante()).toBe(1);

    composant.precedente();
    composant.suivante();

    httpTesting.expectNone(
      (demande) =>
        demande.url === `${base}/produits/`,
    );
  });

  it('inclut les archives puis réinitialise les filtres', async () => {
    categoriesDisponibles();

    await charger();

    composant.recherche.setValue('Riz');
    composant.categorie.setValue(categorieId);
    composant.inclureArchives.setValue(true);
    composant.appliquerFiltres();

    const archives = requetePage(1);

    expect(
      archives.request.params.get('inclure_archives'),
    ).toBe('true');

    archives.flush({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          ...produit,
          archive: true,
          publie: false,
        },
      ],
    });

    await fixture.whenStable();

    expect(element().querySelector('.archive-badge')).toBeNull();
    expect(composant.page()?.results[0].archive).toBe(true);

    composant.reinitialiser();

    const requete = requetePage(1);

    expect(
      requete.request.params.get('inclure_archives'),
    ).toBe('false');

    expect(
      requete.request.params.has('search'),
    ).toBe(false);

    expect(
      requete.request.params.has('categorie'),
    ).toBe(false);

    requete.flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(composant.recherche.value).toBe('');
    expect(composant.categorie.value).toBe('');
    expect(composant.inclureArchives.value).toBe(false);

    expect(composant.filtresAppliques()).toEqual({
      search: '',
      categorie: '',
      inclure_archives: false,
    });

    expect(element().textContent).toContain(
      'Aucun produit ne correspond',
    );
  });

  it('affiche une liste vide sans erreur', async () => {
    categoriesDisponibles();

    requetePage(1).flush({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Aucun produit ne correspond',
    );

    expect(composant.erreur()).toBe('');
    expect(composant.chargement()).toBe(false);
    expect(composant.page()?.count).toBe(0);
  });

  it('conserve les produits si les catégories échouent et permet leur reprise', async () => {
    const requeteCategories = httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/categories/`,
    );

    requeteCategories.flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await charger();

    expect(element().textContent).toContain(
      'Riz test',
    );

    expect(element().textContent).toContain(
      'Catégories indisponibles',
    );

    expect(composant.erreur()).toBe('');

    expect(
      composant.chargementCategories(),
    ).toBe(false);

    composant.chargerCategories();

    categoriesDisponibles();

    await fixture.whenStable();

    expect(composant.erreurCategories()).toBe('');
    expect(composant.categories().length).toBe(1);

    expect(
      composant.categories()[0].nom,
    ).toBe('Alimentation');

    expect(element().textContent).toContain(
      'Riz test',
    );

    httpTesting.expectNone(
      (demande) =>
        demande.url === `${base}/produits/`,
    );
  });

  it('affiche un refus d’accès, bloque les doubles lectures et permet de réessayer', async () => {
    categoriesDisponibles();

    composant.actualiser();
    composant.appliquerFiltres();
    composant.reinitialiser();
    composant.suivante();
    composant.precedente();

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
      'Aucun produit ne correspond',
    );

    expect(composant.page()).toBeNull();
    expect(composant.chargement()).toBe(false);

    composant.actualiser();

    await charger();

    expect(composant.erreur()).toBe('');

    expect(element().textContent).toContain(
      'Riz test',
    );
  });

  it('empêche la soumission native et applique les filtres', async () => {
    categoriesDisponibles();

    await charger();

    const champ =
      element().querySelector<HTMLInputElement>(
        '#recherche-produits',
      );

    expect(champ).not.toBeNull();

    champ!.value = 'Riz';

    champ!.dispatchEvent(
      new Event('input', {
        bubbles: true,
      }),
    );

    const formulaire =
      element().querySelector<HTMLFormElement>(
        'form',
      );

    expect(formulaire).not.toBeNull();

    const evenement = new Event('submit', {
      bubbles: true,
      cancelable: true,
    });

    formulaire!.dispatchEvent(evenement);

    expect(
      evenement.defaultPrevented,
    ).toBe(true);

    expect(
      composant.filtresAppliques().search,
    ).toBe('Riz');

    const requete = requetePage(1);

    expect(
      requete.request.params.get('search'),
    ).toBe('Riz');

    requete.flush({
      count: 1,
      next: null,
      previous: null,
      results: [
        produit,
      ],
    });

    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
    expect(composant.chargement()).toBe(false);
  });
});

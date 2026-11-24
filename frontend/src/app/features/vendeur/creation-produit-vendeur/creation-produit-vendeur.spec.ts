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
  CreationProduitVendeurPage,
} from './creation-produit-vendeur';

describe('CreationProduitVendeurPage', () => {
  let fixture: ComponentFixture<CreationProduitVendeurPage>;
  let composant: CreationProduitVendeurPage;
  let httpTesting: HttpTestingController;

  const base = '/api/vendeur/catalogue';
  const categorieId = '11111111-1111-4111-8111-111111111111';
  const produitId = '22222222-2222-4222-8222-222222222222';

  const produit = {
    id: produitId,
    categorie_id: categorieId,
    categorie_nom: 'Alimentation',
    reference: 'RIZ-NEW-001',
    nom: 'Sac de riz',
    description: 'Produit test',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '0.500',
    seuil_alerte_stock: '2.000',
    publie: false,
    archive: false,
    images: [],
    cree_le: '2026-11-14T09:00:00Z',
    modifie_le: '2026-11-14T09:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreationProduitVendeurPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CreationProduitVendeurPage);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function requeteCategories() {
    return httpTesting.expectOne(
      (demande) => demande.url === `${base}/categories/`,
    );
  }

  async function chargerCategories(
    avecCategorieActive = true,
  ): Promise<void> {
    requeteCategories().flush({
      count: avecCategorieActive ? 2 : 1,
      next: null,
      previous: null,
      results: [
        ...(avecCategorieActive ? [{
          id: categorieId,
          nom: 'Alimentation',
          active: true,
        }] : []),
        {
          id: '33333333-3333-4333-8333-333333333333',
          nom: 'Categorie inactive',
          active: false,
        },
      ],
    });

    await fixture.whenStable();
  }

  function remplir(): void {
    composant.formulaire.setValue({
      categorie_id: categorieId,
      reference: ' RIZ-NEW-001 ',
      nom: ' Sac de riz ',
      description: ' Produit test ',
      prix: '15000,00',
      unite_vente: ' sac ',
      seuil_alerte_stock: '2.000',
      stock_initial: '10.000',
    });
  }

  function creation() {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/produits/` &&
        demande.method === 'POST',
    );
  }

  function aucuneCreation(): void {
    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );
  }

  it('charge les catégories et ne propose que les actives', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement des catégories',
    );

    await chargerCategories();

    expect(composant.categories().length).toBe(1);
    expect(element().textContent).toContain('Alimentation');
    expect(element().textContent).not.toContain('Categorie inactive');
  });

  it('refuse les champs obligatoires vides ou composés d’espaces', async () => {
    await chargerCategories();

    remplir();
    composant.formulaire.controls.nom.setValue('   ');
    composant.enregistrer();

    await fixture.whenStable();

    expect(composant.formulaire.controls.nom.invalid).toBe(true);
    expect(element().textContent).toContain(
      'Vérifiez les champs obligatoires',
    );

    aucuneCreation();
  });

  it('refuse les prix, stocks et seuils négatifs ou trop précis', async () => {
    await chargerCategories();
    remplir();
    const prix = composant.formulaire.controls.prix;
    for (const valeur of ['-1', '1.001', '12345678901.00']) {
      prix.setValue(valeur);
      expect(prix.invalid).toBe(true);
    }
    prix.setValue('0.00');
    expect(prix.valid).toBe(true);
    for (const controle of [composant.formulaire.controls.stock_initial, composant.formulaire.controls.seuil_alerte_stock]) {
      for (const valeur of ['-1', '1.0001', '1000000000']) {
        controle.setValue(valeur);
        expect(controle.invalid).toBe(true);
      }
      controle.setValue('0.000');
      expect(controle.valid).toBe(true);
    }
    composant.formulaire.controls.stock_initial.setValue('-1');
    composant.enregistrer();
    aucuneCreation();
  });
  it('normalise la saisie et bloque les doubles envois', async () => {
    await chargerCategories();

    remplir();
    composant.enregistrer();
    composant.enregistrer();

    const requete = creation();

    expect(requete.request.body).toEqual({
      categorie_id: categorieId,
      reference: 'RIZ-NEW-001',
      nom: 'Sac de riz',
      description: 'Produit test',
      prix: '15000.00',
      unite_vente: 'sac',
      quantite_minimale: '0.500',
      pas_quantite: '1.000',
      seuil_alerte_stock: '2.000',
      stock_initial: '10.000',
    });

    expect(composant.formulaire.disabled).toBe(true);

    requete.flush(produit);

    await fixture.whenStable();

    expect(composant.envoi()).toBe(false);
    expect(composant.produitCree()?.id).toBe(produitId);
  });

  it('bloque la création sans catégorie active', async () => {
    await chargerCategories(false);

    remplir();
    composant.enregistrer();

    expect(element().textContent).toContain(
      'Aucune catégorie active disponible',
    );

    expect(composant.erreur()).toContain(
      'Choisissez une catégorie active',
    );

    aucuneCreation();
  });

  it('permet de reprendre le chargement des catégories après erreur', async () => {
    requeteCategories().flush(
      {},
      { status: 503, statusText: 'Service Unavailable' },
    );

    await fixture.whenStable();

    expect(composant.erreurCategories()).not.toBe('');

    remplir();
    composant.enregistrer();
    aucuneCreation();

    composant.chargerCategories();
    await chargerCategories();

    expect(composant.erreurCategories()).toBe('');
    expect(composant.categories().length).toBe(1);
  });

  it('affiche une référence dupliquée sans perdre la saisie', async () => {
    await chargerCategories();

    remplir();
    composant.enregistrer();

    creation().flush(
      { reference: ['Cette référence existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Cette référence existe déjà.',
    );

    expect(composant.formulaire.controls.nom.value).toBe('Sac de riz');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.envoi()).toBe(false);
  });

  it('bloque toute nouvelle création après une erreur réseau', async () => {
    await chargerCategories();

    remplir();
    composant.enregistrer();

    creation().error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);

    composant.enregistrer();
    aucuneCreation();

    expect(element().textContent).toContain(
      'Vérifier la liste des produits',
    );
  });

  it('affiche la réponse serveur et ne recrée pas après réussite', async () => {
    await chargerCategories();

    remplir();
    composant.enregistrer();

    creation().flush(produit);

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Le produit « Sac de riz » a été créé.',
    );
    expect(element().textContent).toContain('Non publié');

    expect(
      element().querySelector(
        `a[href="/vendeur/produits/${produitId}"]`,
      ),
    ).not.toBeNull();

    expect(element().querySelector('form')).toBeNull();

    composant.enregistrer();
    aucuneCreation();
  });

  it('empêche la soumission native du formulaire', async () => {
    await chargerCategories();

    remplir();

    const evenement = new Event('submit', {
      bubbles: true,
      cancelable: true,
    });

    element().querySelector('form')!.dispatchEvent(evenement);

    expect(evenement.defaultPrevented).toBe(true);

    creation().flush(produit);

    await fixture.whenStable();
  });
});

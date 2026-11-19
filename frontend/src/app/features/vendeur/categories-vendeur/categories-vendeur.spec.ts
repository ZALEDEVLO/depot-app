import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import { API_BASE_URL } from '../../../core/config/api.config';
import {
  CategorieVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';

import { CategoriesVendeur } from './categories-vendeur';

describe('CategoriesVendeur', () => {
  let fixture: ComponentFixture<CategoriesVendeur>;
  let composant: CategoriesVendeur;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/catalogue/categories/';

  const categorie: CategorieVendeur = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: 'Produits alimentaires',
    image: null,
    active: true,
    ordre_affichage: 1,
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoriesVendeur],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesVendeur);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function lecturePage(numero = 1) {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === url &&
        demande.method === 'GET' &&
        demande.params.get('page') === String(numero),
    );
  }

  async function charger(
    numero = 1,
    avecSuite = false,
  ): Promise<void> {
    lecturePage(numero).flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite ? `${url}?page=${numero + 1}` : null,
      previous: numero > 1 ? `${url}?page=${numero - 1}` : null,
      results: [categorie],
    });

    await fixture.whenStable();
  }

  function remplir(): void {
    composant.formulaire.setValue({
      nom: '  Boissons  ',
      description: '  Eau et jus  ',
      ordre_affichage: 2,
    });
  }

  it('affiche le chargement puis la liste et l’état des catégories', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement des catégories',
    );

    await charger();

    expect(element().textContent).toContain('Alimentation');
    expect(element().textContent).toContain('Active');
    expect(element().textContent).toContain('Produits alimentaires');
  });

  it('refuse un nom vide ou composé d’espaces', async () => {
    await charger();

    composant.nouvelleCategorie();
    composant.formulaire.controls.nom.setValue('   ');
    composant.enregistrer();

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Le nom est obligatoire',
    );

    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );
  });

  it('crée avec les valeurs normalisées et bloque les doubles envois', async () => {
    await charger();

    composant.nouvelleCategorie();
    remplir();

    composant.enregistrer();
    composant.enregistrer();
    composant.actualiser();

    const requete = httpTesting.expectOne(
      (demande) => demande.url === url && demande.method === 'POST',
    );

    expect(requete.request.body).toEqual({
      nom: 'Boissons',
      description: 'Eau et jus',
      ordre_affichage: 2,
    });

    expect(composant.formulaire.disabled).toBe(true);

    requete.flush({
      ...categorie,
      nom: 'Boissons',
      description: 'Eau et jus',
      ordre_affichage: 2,
    });

    await charger();

    expect(composant.formulaireOuvert()).toBe(false);
    expect(composant.envoi()).toBe(false);
    expect(composant.information()).toContain('a été créée');
  });

  it('modifie une catégorie inactive sans changer son état', async () => {
    await charger();

    composant.modifierCategorie({
      ...categorie,
      active: false,
    });

    expect(composant.formulaire.controls.nom.value).toBe(
      'Alimentation',
    );

    remplir();
    composant.enregistrer();

    const requete = httpTesting.expectOne(
      `${url}${categorie.id}/`,
    );

    expect(requete.request.method).toBe('PATCH');

    expect(requete.request.body).toEqual({
      nom: 'Boissons',
      description: 'Eau et jus',
      ordre_affichage: 2,
    });

    requete.flush({
      ...categorie,
      nom: 'Boissons',
      active: false,
    });

    await charger();

    expect(composant.information()).toContain('a été modifiée');
  });

  it('affiche un nom dupliqué et conserve la saisie', async () => {
    await charger();

    composant.nouvelleCategorie();
    remplir();
    composant.enregistrer();

    httpTesting.expectOne(
      (demande) => demande.url === url && demande.method === 'POST',
    ).flush(
      { nom: ['Ce nom existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Ce nom existe déjà.');
    expect(composant.formulaireOuvert()).toBe(true);
    expect(composant.formulaire.controls.nom.value).toBe('Boissons');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.envoi()).toBe(false);
  });

  it('bloque un nouvel envoi après erreur réseau jusqu’à une lecture réussie', async () => {
    await charger();

    composant.nouvelleCategorie();
    remplir();
    composant.enregistrer();

    httpTesting.expectOne(
      (demande) => demande.url === url && demande.method === 'POST',
    ).error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);

    composant.enregistrer();

    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );

    composant.actualiser();
    await charger();

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.formulaireOuvert()).toBe(false);
    expect(composant.information()).toContain('Liste actualisée');
  });

  it('gère la pagination et les limites de pages', async () => {
    await charger(1, true);

    composant.suivante();
    await charger(2);

    expect(composant.pageCourante()).toBe(2);

    composant.precedente();
    await charger();

    expect(composant.pageCourante()).toBe(1);

    composant.precedente();
    composant.suivante();

    httpTesting.expectNone(
      (demande) => demande.url === url,
    );
  });

  it('refuse un nom trop long et un ordre non entier ou négatif', async () => {
    await charger();

    composant.nouvelleCategorie();

    composant.formulaire.setValue({
      nom: 'a'.repeat(101),
      description: '',
      ordre_affichage: 0,
    });

    composant.enregistrer();

    expect(
      composant.formulaire.controls.nom.hasError('maxlength'),
    ).toBe(true);

    composant.formulaire.controls.nom.setValue('Valide');

    for (const ordre of [-1, 1.5]) {
      composant.formulaire.controls.ordre_affichage.setValue(ordre);
      composant.enregistrer();

      expect(
        composant.formulaire.controls.ordre_affichage.invalid,
      ).toBe(true);
    }

    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );
  });

  it('affiche un accès refusé et permet de réessayer la liste', async () => {
    lecturePage().flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Accès refusé.');
    expect(composant.page()).toBeNull();

    composant.actualiser();
    await charger();

    expect(composant.erreurListe()).toBe('');
  });

  it('intercepte la soumission et permet de fermer sans envoyer', async () => {
    await charger();

    composant.nouvelleCategorie();
    remplir();

    await fixture.whenStable();

    const soumission = new Event('submit', {
      bubbles: true,
      cancelable: true,
    });

    element().querySelector('form')!.dispatchEvent(soumission);

    expect(soumission.defaultPrevented).toBe(true);

    httpTesting.expectOne(
      (demande) => demande.url === url && demande.method === 'POST',
    ).flush({
      ...categorie,
      nom: 'Boissons',
    });

    await charger();

    composant.nouvelleCategorie();
    composant.fermerFormulaire();
    composant.enregistrer();

    expect(composant.formulaireOuvert()).toBe(false);

    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );
  });
});

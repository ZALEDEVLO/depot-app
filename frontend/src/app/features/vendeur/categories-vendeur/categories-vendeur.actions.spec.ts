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

describe('CategoriesVendeur — activation et désactivation', () => {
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
        { provide: API_BASE_URL, useValue: '/api' },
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
        demande.method === 'GET' &&
        demande.url === url &&
        demande.params.get('page') === String(numero),
    );
  }

  async function charger(
    active = true,
    numero = 1,
    avecSuite = false,
  ): Promise<void> {
    lecturePage(numero).flush({
      count: avecSuite || numero > 1 ? 11 : 1,
      next: avecSuite ? `${url}?page=${numero + 1}` : null,
      previous: numero > 1 ? `${url}?page=${numero - 1}` : null,
      results: [{ ...categorie, active }],
    });

    await fixture.whenStable();
  }

  function action(nom: 'activer' | 'desactiver') {
    return httpTesting.expectOne(
      (demande) =>
        demande.method === 'POST' &&
        demande.url === `${url}${categorie.id}/${nom}/`,
    );
  }

  function aucuneEcriture(): void {
    httpTesting.expectNone(
      (demande) =>
        demande.method === 'POST' ||
        demande.method === 'PATCH',
    );
  }

  it('demande confirmation dans la carte et annule sans écriture', async () => {
    await charger();

    const bouton = Array.from(
      element().querySelectorAll<HTMLButtonElement>('button'),
    ).find(
      (elementBouton) =>
        elementBouton.textContent?.trim() === 'Désactiver',
    );

    expect(bouton).toBeDefined();

    bouton!.click();

    await fixture.whenStable();

    const confirmation = element().querySelector('.confirmation');

    expect(confirmation?.textContent).toContain('Alimentation');
    expect(confirmation?.textContent).toContain(
      'Confirmer la désactivation',
    );
    expect(confirmation?.textContent).toContain(
      'ne seront plus',
    );

    aucuneEcriture();

    composant.annulerChangementEtat();

    await fixture.whenStable();

    expect(element().querySelector('.confirmation')).toBeNull();
    expect(composant.page()?.results[0].active).toBe(true);

    composant.confirmerChangementEtat();
    aucuneEcriture();
  });

  it('désactive seulement après confirmation et bloque les doubles envois', async () => {
    await charger();

    composant.demanderChangementEtat(categorie);

    expect(composant.page()?.results[0].active).toBe(true);

    composant.confirmerChangementEtat();
    composant.confirmerChangementEtat();
    composant.actualiser();
    composant.nouvelleCategorie();
    composant.modifierCategorie(categorie);
    composant.annulerChangementEtat();
    composant.suivante();
    composant.precedente();

    const requete = action('desactiver');

    expect(requete.request.body).toEqual({});
    expect(composant.envoi()).toBe(true);
    expect(composant.confirmation()?.id).toBe(categorie.id);
    expect(composant.formulaireOuvert()).toBe(false);

    requete.flush({
      ...categorie,
      active: false,
    });

    await charger(false);

    expect(composant.page()?.results[0].active).toBe(false);
    expect(composant.confirmation()).toBeNull();
    expect(composant.information()).toContain('désactivée');
    expect(composant.envoi()).toBe(false);

    composant.confirmerChangementEtat();
    aucuneEcriture();
  });

  it('propose l’activation pour une catégorie inactive', async () => {
    await charger(false);

    composant.demanderChangementEtat({
      ...categorie,
      active: false,
    });

    await fixture.whenStable();

    expect(element().querySelector('.confirmation')?.textContent)
      .toContain('Confirmer l’activation');

    composant.confirmerChangementEtat();

    expect(composant.page()?.results[0].active).toBe(false);

    action('activer').flush({
      ...categorie,
      active: true,
    });

    await charger(true);

    expect(composant.page()?.results[0].active).toBe(true);
    expect(composant.information()).toContain('activée');
  });

  it('ne permet pas une action d’état pendant une saisie de formulaire', async () => {
    await charger();

    composant.modifierCategorie(categorie);
    composant.formulaire.controls.nom.setValue('Saisie conservée');

    composant.demanderChangementEtat(categorie);
    composant.confirmerChangementEtat();

    expect(composant.confirmation()).toBeNull();
    expect(composant.formulaire.controls.nom.value).toBe(
      'Saisie conservée',
    );

    aucuneEcriture();
  });

  it('affiche un refus métier sans annoncer de réussite', async () => {
    await charger();

    composant.demanderChangementEtat(categorie);
    composant.confirmerChangementEtat();

    action('desactiver').flush(
      { detail: 'Opération refusée.' },
      { status: 400, statusText: 'Bad Request' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Opération refusée.');
    expect(composant.page()?.results[0].active).toBe(true);
    expect(composant.information()).toBe('');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.envoi()).toBe(false);
    expect(composant.confirmation()).not.toBeNull();

    aucuneEcriture();
  });

  it('bloque après erreur réseau jusqu’à une lecture réussie', async () => {
    await charger();

    composant.demanderChangementEtat(categorie);
    composant.confirmerChangementEtat();

    action('desactiver').error(
      new ProgressEvent('error'),
    );

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.information()).toBe('');

    composant.confirmerChangementEtat();
    composant.nouvelleCategorie();

    aucuneEcriture();

    composant.actualiser();

    lecturePage().flush(
      {},
      { status: 503, statusText: 'Service Unavailable' },
    );

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);

    composant.actualiser();

    await charger(false);

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.confirmation()).toBeNull();
    expect(composant.page()?.results[0].active).toBe(false);
    expect(composant.information()).toContain('Liste actualisée');

    aucuneEcriture();
  });

  it('conserve la page courante après une action réussie', async () => {
    await charger(true, 1, true);

    composant.suivante();

    await charger(true, 2);

    composant.demanderChangementEtat(categorie);
    composant.confirmerChangementEtat();

    action('desactiver').flush({
      ...categorie,
      active: false,
    });

    await charger(false, 2);

    expect(composant.pageCourante()).toBe(2);
    expect(composant.page()?.results[0].active).toBe(false);
  });

  it('distingue une action réussie d’un échec du rechargement', async () => {
    await charger();

    composant.demanderChangementEtat(categorie);
    composant.confirmerChangementEtat();

    action('desactiver').flush({
      ...categorie,
      active: false,
    });

    lecturePage().flush(
      {},
      { status: 503, statusText: 'Service Unavailable' },
    );

    await fixture.whenStable();

    expect(composant.information()).toContain('désactivée');
    expect(composant.erreurListe()).not.toBe('');
    expect(composant.page()).toBeNull();
    expect(composant.confirmation()).toBeNull();
    expect(composant.envoi()).toBe(false);

    composant.actualiser();

    await charger(false);

    expect(composant.erreurListe()).toBe('');
    expect(composant.page()?.results[0].active).toBe(false);

    aucuneEcriture();
  });
});

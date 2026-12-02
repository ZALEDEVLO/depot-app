import { of } from 'rxjs';
import { CatalogueService } from '../../core/catalogue/catalogue.service';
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

import { API_BASE_URL } from '../../core/config/api.config';
import {
  Panier as ModelePanier,
} from '../../core/panier/panier.models';

import { Panier } from './panier';

describe('Panier', () => {
  let fixture: ComponentFixture<Panier>;
  let composant: Panier;
  let httpTesting: HttpTestingController;

  const urlPanier = '/api/panier/';
  const ligneId =
    '22222222-2222-4222-8222-222222222222';

  const urlLigne =
    `/api/panier/lignes/${ligneId}/`;

  const panierVide: ModelePanier = {
    panier_id: '11111111-1111-4111-8111-111111111111',
    nombre_lignes: 0,
    articles: [],
    total: '0.00',
    peut_commander: false,
  };

  const panierRempli: ModelePanier = {
    ...panierVide,
    nombre_lignes: 1,
    articles: [
      {
        ligne_id: ligneId,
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Panier],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CatalogueService, useValue: {
          obtenirProduit: (id: string) => of({
            id, reference:'RIZ-001', nom:'Sac de riz', description:'', prix:'15000.00', stock:'10.000',
            unite_vente:'sac', quantite_minimale:'1.000', pas_quantite:'1.000', images:[],
            categorie:{id:'categorie',nom:'Alimentation',description:'',image:null,ordre_affichage:0},
          }),
        } },
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(Panier);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function charger(
    panier: ModelePanier = panierRempli,
  ): Promise<void> {
    const requete = httpTesting.expectOne(urlPanier);

    expect(requete.request.method).toBe('GET');

    requete.flush(panier);

    await fixture.whenStable();
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement du panier',
    );

    await charger();

    expect(composant.chargement()).toBe(false);
  });

  it('affiche un panier vide', async () => {
    await charger(panierVide);

    expect(element().textContent).toContain(
      'Votre panier est vide',
    );
    expect(element().querySelectorAll('article')).toHaveLength(0);
  });

  it('affiche les lignes et les montants reçus', async () => {
    await charger();

    expect(element().textContent).toContain('Sac de riz');
    expect(element().textContent).toContain('15000.00');
    expect(element().textContent?.replace(/\s/g, ' ')).toContain('30 000 FCFA');

    expect(
      composant.controleQuantite(ligneId).value,
    ).toBe('2');
  });

  it('modifie une quantité et affiche le panier actualisé', async () => {
    await charger();

    composant.controleQuantite(ligneId).setValue('3');
    composant.modifier(ligneId);

    const requete = httpTesting.expectOne(urlLigne);

    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual({
      quantite: '3',
    });

    requete.flush({
      ...panierRempli,
      articles: [
        {
          ...panierRempli.articles[0],
          quantite: '3.000',
          total_ligne: '45000.00',
        },
      ],
      total: '45000.00',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Quantité mise à jour.',
    );
    expect(element().textContent?.replace(/\s/g, ' ')).toContain('45 000 FCFA');
    expect(
      composant.controleQuantite(ligneId).value,
    ).toBe('3');
  });

  it('refuse les quantités localement invalides', async () => {
    await charger();

    for (const quantite of [
      '',
      '0',
      '-1',
      'abc',
      '1.0001',
      '0.25',
      '0.75',
      '1.5',
      '2.5',
    ]) {
      composant.controleQuantite(ligneId).setValue(
        quantite,
      );

      composant.modifier(ligneId);

      expect(composant.erreur()).toContain(
        'Quantités autorisées : 0,5',
      );
    }

    httpTesting.expectNone(urlLigne);
  });

  it('retire une ligne', async () => {
    await charger();

    composant.retirer(ligneId);

    const requete = httpTesting.expectOne(urlLigne);

    expect(requete.request.method).toBe('DELETE');

    requete.flush(panierVide);

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Produit retiré du panier.',
    );
    expect(element().textContent).toContain(
      'Votre panier est vide',
    );
  });

  it('permet d’annuler la demande de vidage sans requête', async () => {
    await charger();

    composant.demanderVidage();

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Retirer tous les produits du panier ?',
    );

    composant.annulerVidage();

    await fixture.whenStable();

    expect(composant.confirmationVidage()).toBe(false);

    composant.confirmerVidage();

    httpTesting.expectNone(urlPanier);
  });

  it('vide le panier après confirmation', async () => {
    await charger();

    composant.demanderVidage();
    composant.confirmerVidage();

    const requete = httpTesting.expectOne(urlPanier);

    expect(requete.request.method).toBe('DELETE');

    requete.flush(panierVide);

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Le panier a été vidé.',
    );
    expect(element().textContent).toContain(
      'Votre panier est vide',
    );
  });

  it('empêche une deuxième opération pendant une modification', async () => {
    await charger();

    composant.controleQuantite(ligneId).setValue('3');

    composant.modifier(ligneId);
    composant.modifier(ligneId);
    composant.retirer(ligneId);
    composant.actualiser();

    const requete = httpTesting.expectOne(urlLigne);

    expect(requete.request.method).toBe('PATCH');
    expect(composant.modificationEnCours()).toBe(true);

    httpTesting.expectNone(urlPanier);

    requete.flush(panierRempli);

    await fixture.whenStable();

    expect(composant.modificationEnCours()).toBe(false);
  });

  it('affiche une erreur métier en conservant la saisie', async () => {
    await charger();

    composant.controleQuantite(ligneId).setValue('3');
    composant.modifier(ligneId);

    httpTesting.expectOne(urlLigne).flush(
      {
        quantite: ['Stock insuffisant.'],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Stock insuffisant.',
    );
    expect(
      composant.controleQuantite(ligneId).value,
    ).toBe('3');
    expect(composant.actualisationNecessaire()).toBe(false);
    expect(composant.panier()?.total).toBe('30000.00');
  });

  it('impose une actualisation après une erreur réseau de modification', async () => {
    await charger();

    composant.retirer(ligneId);

    httpTesting
      .expectOne(urlLigne)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(composant.actualisationNecessaire()).toBe(true);

    composant.retirer(ligneId);

    httpTesting.expectNone(urlLigne);

    composant.actualiser();

    const requete = httpTesting.expectOne(urlPanier);

    expect(requete.request.method).toBe('GET');

    requete.flush(panierVide);

    await fixture.whenStable();

    expect(composant.actualisationNecessaire()).toBe(false);
    expect(element().textContent).toContain(
      'Votre panier est vide',
    );
  });

  it('affiche un refus d’accès lors du chargement', async () => {
    httpTesting.expectOne(urlPanier).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Accès au panier refusé.',
    );
    expect(composant.panier()).toBeNull();
  });

  it('permet de relancer un chargement échoué', async () => {
    httpTesting.expectOne(urlPanier).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    expect(composant.erreur()).not.toBe('');

    composant.actualiser();

    await charger();

    expect(composant.erreur()).toBe('');
    expect(element().textContent).toContain('Sac de riz');
  });

  it('signale un panier non commandable et une ligne indisponible', async () => {
    await charger({
      ...panierRempli,
      peut_commander: false,
      articles: [
        {
          ...panierRempli.articles[0],
          disponible: false,
        },
      ],
    });

    expect(element().textContent).toContain(
      'Ce panier ne peut pas être commandé en l’état.',
    );
    expect(element().textContent).toContain(
      'Cette ligne nécessite une vérification.',
    );
  });
});

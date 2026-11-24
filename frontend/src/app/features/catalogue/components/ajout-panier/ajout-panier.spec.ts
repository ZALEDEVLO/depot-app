import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import { API_BASE_URL } from '../../../../core/config/api.config';
import { Produit } from '../../../../core/catalogue/catalogue.models';
import { Panier } from '../../../../core/panier/panier.models';

import { AjoutPanier } from './ajout-panier';

describe('AjoutPanier', () => {
  let fixture: ComponentFixture<AjoutPanier>;
  let composant: AjoutPanier;
  let httpTesting: HttpTestingController;

  const urlAjout = '/api/panier/lignes/';

  const produit: Produit = {
    id: '22222222-2222-4222-8222-222222222222',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: '',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '1.000',
    categorie: {
      id: '11111111-1111-4111-8111-111111111111',
      nom: 'Alimentation',
      description: '',
      image: null,
      ordre_affichage: 1,
    },
    images: [],
  };

  const panier: Panier = {
    panier_id: '33333333-3333-4333-8333-333333333333',
    nombre_lignes: 1,
    articles: [
      {
        ligne_id: '44444444-4444-4444-8444-444444444444',
        produit_id: produit.id,
        reference: produit.reference,
        nom: produit.nom,
        unite_vente: produit.unite_vente,
        quantite: '1.000',
        prix_unitaire: '15000.00',
        total_ligne: '15000.00',
        disponible: true,
      },
    ],
    total: '15000.00',
    peut_commander: true,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AjoutPanier],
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

    fixture = TestBed.createComponent(AjoutPanier);
    composant = fixture.componentInstance;

    fixture.componentRef.setInput('produit', produit);

    await fixture.whenStable();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('initialise la quantité à un indépendamment du minimum', () => {
    expect(
      composant.formulaire.controls.quantite.value,
    ).toBe('1');

    expect(element().textContent).toContain(
      'Ajouter au panier',
    );
    expect(element().textContent).toContain(
      'Quantités autorisées : 0,5',
    );
  });

  it('désactive l’ajout lorsque le stock est nul', async () => {
    fixture.componentRef.setInput('produit', {
      ...produit,
      stock: '0.000',
    });

    await fixture.whenStable();

    const bouton =
      element().querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );

    expect(bouton?.disabled).toBe(true);

    composant.ajouter();

    expect(composant.erreur()).toContain(
      'rupture de stock',
    );

    httpTesting.expectNone(urlAjout);
  });

  it('envoie le produit et la quantité par défaut de un', async () => {
    composant.ajouter();

    const requete = httpTesting.expectOne(urlAjout);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      produit_id: produit.id,
      quantite: '1',
    });

    requete.flush(panier);

    await fixture.whenStable();

    expect(composant.enCours()).toBe(false);
  });

  it('accepte une virgule comme séparateur de saisie', async () => {
    composant.formulaire.controls.quantite.setValue(
      ' 0,500 ',
    );

    composant.ajouter();

    const requete = httpTesting.expectOne(urlAjout);

    expect(requete.request.body).toEqual({
      produit_id: produit.id,
      quantite: '0.500',
    });

    requete.flush(panier);

    await fixture.whenStable();

    expect(
      composant.formulaire.controls.quantite.value,
    ).toBe('0.500');
  });

  it('refuse les quantités vides, négatives ou mal formées', () => {
    for (const quantite of [
      '',
      '0',
      '-1',
      'abc',
      '1.0001',
      '1,2,3',
      '0.25',
      '0.75',
      '1.5',
      '2.5',
    ]) {
      composant.formulaire.controls.quantite.setValue(
        quantite,
      );

      composant.ajouter();

      expect(composant.erreur()).toContain(
        'Quantités autorisées : 0,5',
      );
    }

    httpTesting.expectNone(urlAjout);
  });

  it('empêche les doubles soumissions pendant l’ajout', async () => {
    composant.ajouter();
    composant.ajouter();

    const requete = httpTesting.expectOne(urlAjout);

    expect(composant.enCours()).toBe(true);

    await fixture.whenStable();

    const bouton =
      element().querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );

    expect(bouton?.disabled).toBe(true);

    requete.flush(panier);

    await fixture.whenStable();

    expect(composant.enCours()).toBe(false);
  });

  it('affiche la confirmation et émet le panier reçu', async () => {
    const emission = vi.spyOn(
      composant.panierMisAJour,
      'emit',
    );

    composant.ajouter();

    httpTesting.expectOne(urlAjout).flush(panier);

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Produit ajouté au panier.',
    );
    expect(element().textContent).toContain(
      'Total du panier : 15000.00',
    );
    expect(emission).toHaveBeenCalledWith(panier);
  });

  it('affiche une erreur métier sur la quantité', async () => {
    composant.ajouter();

    httpTesting.expectOne(urlAjout).flush(
      {
        quantite: [
          'La quantité ne respecte pas le pas de vente.',
        ],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'La quantité ne respecte pas le pas de vente.',
    );
    expect(composant.confirmation()).toBe('');
  });

  it('affiche une erreur métier sur le produit', async () => {
    composant.ajouter();

    httpTesting.expectOne(urlAjout).flush(
      {
        produit: ['Ce produit n’est plus disponible.'],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Ce produit n’est plus disponible.',
    );
  });

  it('affiche un refus d’accès', async () => {
    composant.ajouter();

    httpTesting.expectOne(urlAjout).flush(
      { detail: 'Accès refusé.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Ajout refusé.',
    );
    expect(composant.enCours()).toBe(false);
  });

  it('signale un résultat incertain après une erreur réseau sans répéter l’ajout', async () => {
    composant.ajouter();

    httpTesting
      .expectOne(urlAjout)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’ajout peut avoir été effectué',
    );
    expect(element().textContent).toContain(
      'vérifiez le panier',
    );
    expect(composant.confirmation()).toBe('');

    httpTesting.expectNone(urlAjout);
  });

  it('réinitialise la saisie et les messages lorsque le produit change', async () => {
    composant.ajouter();

    httpTesting.expectOne(urlAjout).flush(panier);

    await fixture.whenStable();

    expect(composant.confirmation()).not.toBe('');

    fixture.componentRef.setInput('produit', {
      ...produit,
      id: '55555555-5555-4555-8555-555555555555',
      quantite_minimale: '3.000',
      pas_quantite: '2.000',
    });

    await fixture.whenStable();

    expect(
      composant.formulaire.controls.quantite.value,
    ).toBe('1');
    expect(composant.confirmation()).toBe('');
    expect(composant.erreur()).toBe('');
  });
});

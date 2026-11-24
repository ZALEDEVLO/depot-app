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
  Categorie,
  Produit,
} from '../../core/catalogue/catalogue.models';

import { Catalogue } from './catalogue';

describe('Cartes catalogue compactes conformes au contenu validé', () => {
  let fixture: ComponentFixture<Catalogue>;
  let composant: Catalogue;
  let httpTesting: HttpTestingController;

  const urlCategories = '/api/catalogue/categories/';
  const urlProduits = '/api/catalogue/produits/';

  const categorie: Categorie = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: '',
    image: null,
    ordre_affichage: 1,
  };

  const produit: Produit = {
    id: '22222222-2222-4222-8222-222222222222',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: 'Riz du dépôt',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '1.000',
    categorie,
    images: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Catalogue],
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

    fixture = TestBed.createComponent(Catalogue);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function categoriesInitiales(
    next: string | null = null,
  ): void {
    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlCategories,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('1');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('100');

    requete.flush({
      count: next ? 2 : 1,
      next,
      previous: null,
      results: [categorie],
    });
  }

  function produitsInitiaux(
    results: readonly Produit[] = [produit],
    next: string | null = null,
  ): void {
    const requete = httpTesting.expectOne(
      (demande) => demande.url === urlProduits,
    );

    expect(
      requete.request.params.get('page'),
    ).toBe('1');
    expect(
      requete.request.params.get('page_size'),
    ).toBe('20');

    requete.flush({
      count: next ? 21 : results.length,
      next,
      previous: null,
      results,
    });
  }

  function photo(id: string, chemin: string, principale = false, ordre = 0) {
    return { id, image: chemin, texte_alternatif: `Photo ${id}`, est_principale: principale, ordre_affichage: ordre };
  }
  async function charger(produits: readonly Produit[] = [produit], suite: string | null = null): Promise<void> {
    categoriesInitiales(); produitsInitiaux(produits, suite); await fixture.whenStable();
  }

  function ajouter(index = 0): HTMLButtonElement {
    return element().querySelectorAll<HTMLButtonElement>('app-ajout-panier button')[index];
  }
  function reponsePanier(total = '15000.00') {
    return { panier_id:'panier-test', nombre_lignes:1, articles:[], total, peut_commander:true };
  }

  it('limite les enfants de chaque carte à photo, nom, prix et ajout', async () => {
    await charger([{ ...produit, images:[photo('principale','/media/boisson.jpg',true)] }]);
    const carte = element().querySelector('article.produit')!;
    expect(Array.from(carte.children).map((c)=>c.tagName.toLowerCase())).toEqual(['div','h3','p','app-ajout-panier']);
    expect(carte.children[0].classList.contains('photo-produit')).toBe(true);
    expect(carte.children[1].textContent).toBe(produit.nom);
    expect(carte.children[2].classList.contains('prix-produit')).toBe(true);
    expect(ajouter().textContent?.trim()).toBe('Ajouter');
    expect(carte.querySelector('img')?.getAttribute('src')).toContain('/media/boisson.jpg');
    expect(carte.querySelector('input, select, textarea, details, dl, .reference, .categorie-produit')).toBeNull();
    expect(carte.textContent).not.toContain(produit.description);
    expect(carte.querySelector('.message')).toBeNull();
  });

  it('affiche les unités propres aux produits sans imposer pack à tous', async () => {
    await charger([
      { ...produit, nom:'Fanta orange', unite_vente:'pack', prix:'6500.00' },
      { ...produit, id:'33333333-3333-4333-8333-333333333333', nom:'Coca-Cola', unite_vente:'carton', prix:'12000.00' },
    ]);
    const cartes = element().querySelectorAll('article.produit');
    expect(cartes).toHaveLength(2);
    expect(cartes[0].querySelector('.prix-produit')?.textContent).toContain('6500.00 / pack');
    expect(cartes[1].querySelector('.prix-produit')?.textContent).toContain('12000.00 / carton');
    expect(cartes[0].querySelector('h3')?.textContent).toBe('Fanta orange');
    expect(cartes[1].querySelector('h3')?.textContent).toBe('Coca-Cola');
  });

  it('ajoute une unité même si le catalogue indique un minimum fractionnaire', async () => {
    await charger([{ ...produit, quantite_minimale:'0.125', pas_quantite:'0.025', unite_vente:'kg' }]);
    expect(element().querySelector('article input')).toBeNull();
    ajouter().click();
    const requete=httpTesting.expectOne('/api/panier/lignes/');
    expect(requete.request.body).toEqual({ produit_id:produit.id, quantite:'1' });
    requete.flush(reponsePanier()); await fixture.whenStable();
  });

  it('bloque les doubles clics pendant la demande et conserve la confirmation', async () => {
    await charger();
    ajouter().click(); ajouter().click();
    const requete=httpTesting.expectOne('/api/panier/lignes/');
    await fixture.whenStable();
    expect(ajouter().disabled).toBe(true);
    expect(ajouter().textContent).toContain('Ajout en cours');
    requete.flush(reponsePanier()); await fixture.whenStable();
    expect(ajouter().disabled).toBe(false);
    expect(ajouter().textContent?.trim()).toBe('Ajouter');
    expect(element().querySelector('article [role="status"]')?.textContent).toContain('Produit ajouté au panier.');
    httpTesting.expectNone('/api/panier/lignes/');
  });

  it('ajoute une unité à chaque clic explicite sans répétition automatique', async () => {
    await charger([{ ...produit, quantite_minimale:'3.000' }]);
    for (let i=0;i<2;i++) {
      ajouter().click();
      const requete=httpTesting.expectOne('/api/panier/lignes/');
      expect(requete.request.body).toEqual({ produit_id:produit.id, quantite:'1' });
      requete.flush(reponsePanier()); await fixture.whenStable();
      httpTesting.expectNone('/api/panier/lignes/');
    }
  });

  it('envoie le bon identifiant quand le deuxième produit est ajouté', async () => {
    const autre={ ...produit, id:'33333333-3333-4333-8333-333333333333', nom:'Autre produit', quantite_minimale:'2.000' };
    await charger([produit,autre]);
    ajouter(1).click();
    const requete=httpTesting.expectOne('/api/panier/lignes/');
    expect(requete.request.body).toEqual({ produit_id:autre.id, quantite:'1' });
    requete.flush(reponsePanier()); await fixture.whenStable();
    expect(element().querySelectorAll('article')[0].querySelector('[role="status"]')).toBeNull();
    expect(element().querySelectorAll('article')[1].querySelector('[role="status"]')).not.toBeNull();
  });

  it('affiche un refus métier sans confirmation mensongère ni modification du prix', async () => {
    await charger(); ajouter().click();
    httpTesting.expectOne('/api/panier/lignes/').flush({ quantite:['Minimum refusé par le serveur.'] },{status:400,statusText:'Bad Request'});
    await fixture.whenStable();
    expect(element().querySelector('article [role="alert"]')?.textContent).toContain('Minimum refusé par le serveur.');
    expect(element().querySelector('article [role="status"]')).toBeNull();
    expect(element().querySelector('.prix-produit strong')?.textContent).toBe(produit.prix);
    httpTesting.expectNone('/api/panier/lignes/');
  });

  it('utilise la règle client même si un ancien minimum vaut zéro', async () => {
    await charger([{ ...produit, quantite_minimale: '0.000' }]);
    ajouter().click();
    const requete = httpTesting.expectOne('/api/panier/lignes/');
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({ produit_id: produit.id, quantite: '1' });
    requete.flush(reponsePanier());
    await fixture.whenStable();
    expect(element().querySelector('article [role="alert"]')).toBeNull();
    httpTesting.expectNone('/api/panier/lignes/');
  });
});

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

describe('Recherche et catégories du catalogue mobile', () => {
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

  function pastille(id = ''): HTMLButtonElement {
    return element().querySelector<HTMLButtonElement>(`[data-categorie="${id}"]`)!;
  }
  function repondreProduits(): void {
    httpTesting.expectOne((r) => r.url === urlProduits).flush({count:1,next:null,previous:null,results:[produit]});
  }

  it('présente une barre avec loupe puis les pastilles sans menu déroulant ni gros bouton texte', async () => {
    await charger();
    const formulaire=element().querySelector('.filtres')!;
    expect(formulaire.querySelector('.barre-recherche input[placeholder="Rechercher un produit"]')).not.toBeNull();
    expect(formulaire.querySelector('button[type="submit"]')?.getAttribute('aria-label')).toBe('Rechercher');
    expect(formulaire.querySelector('button svg')).not.toBeNull();
    expect(formulaire.querySelector('button')?.textContent?.trim()).toBe('');
    expect(element().querySelector('select')).toBeNull();
    expect(element().querySelector('.entete p, .entete a')).toBeNull();
    expect(formulaire.nextElementSibling?.classList.contains('categories-catalogue')).toBe(true);
    expect(element().querySelector('label[for="recherche"]')?.classList.contains('visuellement-masque')).toBe(true);
  });
  it('affiche Tous puis uniquement les catégories réellement reçues', async () => {
    await charger();
    expect(Array.from(element().querySelectorAll('.pastille-categorie')).map((p)=>p.textContent?.trim())).toEqual(['Tous',categorie.nom]);
    expect(pastille().getAttribute('aria-pressed')).toBe('true');
    expect(pastille(categorie.id).getAttribute('aria-pressed')).toBe('false');
    expect(element().querySelector('.categories-catalogue')?.getAttribute('role')).toBe('group');
    httpTesting.expectNone((r)=>r.url===urlProduits);
  });
  it('applique une catégorie au clic et met à jour son état sélectionné', async () => {
    await charger(); pastille(categorie.id).click();
    const requete=httpTesting.expectOne((r)=>r.url===urlProduits);
    expect(requete.request.params.get('categorie')).toBe(categorie.id);
    expect(requete.request.params.get('page')).toBe('1');
    requete.flush({count:1,next:null,previous:null,results:[produit]}); await fixture.whenStable();
    expect(pastille(categorie.id).classList.contains('selectionnee')).toBe(true);
    expect(pastille(categorie.id).getAttribute('aria-pressed')).toBe('true');
    expect(pastille().getAttribute('aria-pressed')).toBe('false');
  });
  it('Tous retire le filtre catégorie sans perdre le texte recherché', async () => {
    await charger();
    composant.formulaire.controls.search.setValue('riz'); pastille(categorie.id).click();
    repondreProduits(); await fixture.whenStable();
    pastille().click();
    const requete=httpTesting.expectOne((r)=>r.url===urlProduits);
    expect(requete.request.params.has('categorie')).toBe(false);
    expect(requete.request.params.get('search')).toBe('riz');
    requete.flush({count:1,next:null,previous:null,results:[produit]}); await fixture.whenStable();
    expect(pastille().getAttribute('aria-pressed')).toBe('true');
  });
  it('ne recherche pas pendant la saisie et soumet depuis la loupe', async () => {
    await charger();
    const champ=element().querySelector<HTMLInputElement>('#recherche')!;
    champ.value='  riz  '; champ.dispatchEvent(new Event('input',{bubbles:true})); await fixture.whenStable();
    httpTesting.expectNone((r)=>r.url===urlProduits);
    element().querySelector<HTMLButtonElement>('.loupe-recherche')!.click();
    const requete=httpTesting.expectOne((r)=>r.url===urlProduits);
    expect(requete.request.params.get('search')).toBe('riz');
    expect(requete.request.params.get('page')).toBe('1');
    requete.flush({count:1,next:null,previous:null,results:[produit]}); await fixture.whenStable();
  });
  it('revient à la première page après sélection d’une catégorie', async () => {
    await charger([produit],'/api/catalogue/produits/?page=2');
    composant.suivante();
    httpTesting.expectOne((r)=>r.url===urlProduits).flush({count:21,next:null,previous:'page=1',results:[produit]});
    await fixture.whenStable();
    expect(composant.pageCourante()).toBe(2);
    pastille(categorie.id).click();
    const requete=httpTesting.expectOne((r)=>r.url===urlProduits);
    expect(requete.request.params.get('page')).toBe('1');
    expect(requete.request.params.get('categorie')).toBe(categorie.id);
    requete.flush({count:1,next:null,previous:null,results:[produit]}); await fixture.whenStable();
    expect(composant.pageCourante()).toBe(1);
  });
  it('conserve les produits et permet de recharger les catégories après erreur', async () => {
    httpTesting.expectOne((r)=>r.url===urlCategories).flush({}, {status:503,statusText:'Service Unavailable'});
    produitsInitiaux(); await fixture.whenStable();
    expect(element().querySelector('article h3')?.textContent).toBe(produit.nom);
    expect(element().querySelectorAll('.pastille-categorie')).toHaveLength(1);
    const bouton=Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b)=>b.textContent?.trim()==='Réessayer les catégories')!;
    bouton.click(); categoriesInitiales(); await fixture.whenStable();
    expect(pastille(categorie.id)).not.toBeNull();
    httpTesting.expectNone((r)=>r.url===urlProduits);
  });
  it('ajoute les catégories des pages suivantes sans inventer de pastille', async () => {
    categoriesInitiales('/api/catalogue/categories/?page=2'); produitsInitiaux(); await fixture.whenStable();
    const bouton=Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b)=>b.textContent?.trim()==='Charger plus de catégories')!;
    bouton.click();
    const autre={...categorie,id:'44444444-4444-4444-8444-444444444444',nom:'Boissons'};
    httpTesting.expectOne((r)=>r.url===urlCategories && r.params.get('page')==='2').flush({count:2,next:null,previous:'page=1',results:[autre]});
    await fixture.whenStable();
    expect(Array.from(element().querySelectorAll('.pastille-categorie')).map((p)=>p.textContent?.trim())).toEqual(['Tous',categorie.nom,'Boissons']);
    expect(pastille(autre.id).getAttribute('aria-pressed')).toBe('false');
    httpTesting.expectNone((r)=>r.url===urlProduits);
  });
});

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

describe('Design mobile du catalogue', () => {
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

  it('affiche la photo principale renvoyée par l’API même si elle est seconde', async () => {
    await charger([{ ...produit, images: [photo('secondaire', '/media/secondaire.jpg'), photo('principale', '/media/principale.jpg', true)] }]);
    const image = element().querySelector<HTMLImageElement>('.photo-produit img')!;
    expect(image.getAttribute('src')).toContain('/media/principale.jpg');
    expect(image.alt).toBe('Photo principale');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(element().querySelector('.sans-photo')).toBeNull();
  });
  it('affiche un remplacement local sans inventer de photo si les images sont absentes', async () => {
    await charger();
    expect(element().querySelector('.photo-produit img')).toBeNull();
    expect(element().querySelector('.sans-photo')?.getAttribute('aria-label')).toBe('Photo indisponible pour Sac de riz');
    expect(composant.page()?.results[0].images).toEqual([]);
  });
  it('essaie une autre photo après erreur puis affiche le remplacement sans boucle', async () => {
    await charger([{ ...produit, images: [photo('principale', '/media/principale.jpg', true), photo('autre', '/media/autre.jpg')] }]);
    element().querySelector('.photo-produit img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element().querySelector('img')?.getAttribute('src')).toContain('/media/autre.jpg');
    element().querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element().querySelector('img')).toBeNull();
    expect(element().querySelector('.sans-photo')).not.toBeNull();
    httpTesting.expectNone((r) => r.url === urlProduits);
  });
  it('conserve le prix et l’unité exacts sans champ ni détails dans la carte compacte', async () => {
    await charger([{ ...produit, prix: '1234.567890', quantite_minimale: '0.125', pas_quantite: '0.025', unite_vente: 'kg' }]);
    expect(element().querySelector('.prix-produit strong')?.textContent).toBe('1234.567890');
    expect(element().querySelector('.unite-produit')?.textContent).toContain('kg');
    expect(element().querySelector('article input')).toBeNull();
    expect(element().querySelector('article label')).toBeNull();
    expect(element().querySelector('article details')).toBeNull();
    expect(composant.page()?.results[0].quantite_minimale).toBe('0.125');
    expect(composant.page()?.results[0].pas_quantite).toBe('0.025');
  });
  it('soumet la recherche puis applique la catégorie depuis sa pastille', async () => {
    await charger();
    const champ = element().querySelector<HTMLInputElement>('#recherche')!;
    champ.value = '  riz  '; champ.dispatchEvent(new Event('input', { bubbles: true }));
    const evenement = new Event('submit', { bubbles: true, cancelable: true });
    element().querySelector('.filtres')!.dispatchEvent(evenement);
    expect(evenement.defaultPrevented).toBe(true);
    const recherche = httpTesting.expectOne((r) => r.url === urlProduits);
    expect(recherche.request.params.get('search')).toBe('riz');
    expect(recherche.request.params.has('categorie')).toBe(false);
    recherche.flush({ count: 1, next: null, previous: null, results: [produit] });
    await fixture.whenStable();
    element().querySelector<HTMLButtonElement>(`[data-categorie="${categorie.id}"]`)!.click();
    const requete = httpTesting.expectOne((r) => r.url === urlProduits);
    expect(requete.request.params.get('search')).toBe('riz');
    expect(requete.request.params.get('categorie')).toBe(categorie.id);
    expect(requete.request.params.get('page')).toBe('1');
    requete.flush({ count: 1, next: null, previous: null, results: [produit] });
    await fixture.whenStable();
    expect(element().querySelector(`[data-categorie="${categorie.id}"]`)?.getAttribute('aria-pressed')).toBe('true');
  });
  it('garde les filtres appliqués pendant la pagination malgré une nouvelle saisie', async () => {
    await charger();
    composant.formulaire.setValue({ search: 'riz', categorie: categorie.id }); composant.rechercher();
    produitsInitiaux([produit], '/api/catalogue/produits/?page=2'); await fixture.whenStable();
    composant.formulaire.controls.search.setValue('non appliqué');
    const bouton = Array.from(element().querySelectorAll<HTMLButtonElement>('.pagination button')).find((b) => b.textContent?.trim() === 'Suivante')!;
    bouton.click();
    const requete = httpTesting.expectOne((r) => r.url === urlProduits);
    expect(requete.request.params.get('search')).toBe('riz');
    expect(requete.request.params.get('page')).toBe('2');
    requete.flush({ count: 21, next: null, previous: 'page=1', results: [produit] }); await fixture.whenStable();
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 2');
  });
  it('utilise le compteur serveur même si la page ne comporte qu’un produit', async () => {
    categoriesInitiales();
    httpTesting.expectOne((r) => r.url === urlProduits).flush({ count: 23, next: 'page=2', previous: null, results: [produit] });
    await fixture.whenStable();
    expect(element().querySelector('.compteur')?.textContent).toContain('23 produit(s)');
    expect(element().querySelectorAll('article.produit')).toHaveLength(1);
  });
  it('garde l’ajout indisponible pour un produit en rupture', async () => {
    await charger([{ ...produit, stock: '0.000' }]);
    expect(element().querySelector('app-ajout-panier button')?.getAttribute('aria-label')).toContain('Rupture de stock');
    expect(element().querySelector<HTMLButtonElement>('app-ajout-panier button')?.disabled).toBe(true);
    expect(element().querySelector('app-ajout-panier button')?.textContent).toContain('Indisponible');
    httpTesting.expectNone((r) => r.method !== 'GET');
  });
  it('ajoute depuis le bouton compact avec le produit et une unité par défaut', async () => {
    await charger();
    element().querySelector<HTMLButtonElement>('app-ajout-panier button')!.click();
    const requete = httpTesting.expectOne('/api/panier/lignes/');
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({ produit_id: produit.id, quantite: '1' });
    requete.flush({ panier_id: 'panier', nombre_lignes: 1, articles: [], total: '15000.00', peut_commander: true });
    await fixture.whenStable();
    expect(element().querySelector('app-ajout-panier [role="status"]')?.textContent).toContain('Total du panier : 15000.00');
  });
  it('conserve l’avertissement de résultat incertain sans répétition automatique', async () => {
    await charger();
    element().querySelector('app-ajout-panier form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    httpTesting.expectOne('/api/panier/lignes/').error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(element().querySelector('app-ajout-panier [role="alert"]')?.textContent).toContain('L’ajout peut avoir été effectué');
    httpTesting.expectNone('/api/panier/lignes/');
  });
});

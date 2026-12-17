import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { ProduitsVendeur } from './produits-vendeur';

describe('Design de la liste produits vendeur', () => {
  let fixture: ComponentFixture<ProduitsVendeur>;
  let composant: ProduitsVendeur;
  let http: HttpTestingController;
  const base = '/api/vendeur/catalogue';
  const id = '11111111-1111-4111-8111-111111111111';
  const produit: ProduitVendeur = {
    id, categorie_id: 'categorie-test', categorie_nom: 'Alimentation', reference: 'RIZ-001', nom: 'Riz test',
    description: '', prix: '15000.00', stock: '10.000', unite_vente: 'sac', quantite_minimale: '1.000',
    pas_quantite: '1.000', seuil_alerte_stock: '2.000', publie: false, archive: false, images: [],
    cree_le: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T16:00:00Z',
  };
  const premiere = { id: 'photo-1', image: '/media/premiere.png', texte_alternatif: 'Photo', ordre_affichage: 0, est_principale: false };
  const principale = { ...premiere, id: 'photo-2', image: '/media/principale.png', est_principale: true };
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ProduitsVendeur], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProduitsVendeur);
    composant = fixture.componentInstance;
    http.expectOne((r) => r.url === `${base}/categories/`).flush({ count: 0, next: null, previous: null, results: [] });
  });
  afterEach(() => http.verify());
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  async function charger(contenu: ProduitVendeur[] = [produit], total = contenu.length): Promise<void> {
    http.expectOne((r) => r.url === `${base}/produits/`).flush({ count: total, next: null, previous: null, results: contenu });
    await fixture.whenStable();
  }

  it('propose la création via la route existante', async () => {
    await charger();
    expect(element().querySelector('a[href="/vendeur/produits/nouveau"]')?.textContent).toContain('Ajouter un produit');
  });
  it('présente un tableau avec les colonnes métier attendues', async () => {
    await charger();
    const colonnes = Array.from(element().querySelectorAll('thead th')).map((c) => c.textContent?.trim());
    expect(colonnes).toEqual(['Produit', 'Catégorie', 'Prix', 'Action']);
    expect(element().querySelector('tbody th[scope="row"]')?.textContent).toContain('Riz test');
    expect(element().querySelector(`a[href="/vendeur/produits/${id}"]`)?.getAttribute('aria-label'))
      .toBe('Voir la fiche produit de Riz test');
  });
  it('utilise l’image principale plutôt que la première image', async () => {
    await charger([{ ...produit, images: [premiere, principale] }]);
    const image = element().querySelector('img');
    expect(image?.getAttribute('src')).toBe('/media/principale.png');
    expect(image?.getAttribute('alt')).toBe('Photo de Riz test');
    expect(image?.getAttribute('loading')).toBe('lazy');
  });
  it('utilise la première image disponible en absence de principale', async () => {
    await charger([{ ...produit, images: [premiere] }]);
    expect(element().querySelector('img')?.getAttribute('src')).toBe('/media/premiere.png');
  });
  it('affiche un remplacement local si le produit n’a pas de photo', async () => {
    await charger();
    expect(element().querySelector('img')).toBeNull();
    expect(element().querySelector('[role="img"][aria-label="Sans photo"]')).not.toBeNull();
  });
  it('remplace une image qui échoue sans boucler sur la même URL', async () => {
    await charger([{ ...produit, images: [principale] }]);
    element().querySelector('img')?.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element().querySelector('img')).toBeNull();
    expect(element().querySelector('[aria-label="Sans photo"]')).not.toBeNull();
  });
  it('conserve le prix sans arrondi de présentation et retire le stock de la liste', async () => {
    await charger();
    expect(element().querySelector('.prix')?.textContent?.trim()).toBe('15000.00');
    expect(element().querySelector('.stock')).toBeNull();
    expect(composant.page()?.results[0].stock).toBe('10.000');
  });
  it('retire les colonnes publication et archivage sans changer les données serveur', async () => {
    await charger([{ ...produit, archive: true }]);
    expect(element().querySelector('.archive-badge')).toBeNull();
    expect(composant.page()?.results[0].archive).toBe(true);
    expect(element().querySelector('tbody')?.textContent).not.toContain('Non publié');
  });
  it('utilise le total serveur sans le confondre avec la taille de la page', async () => {
    await charger([produit], 42);
    expect(element().querySelector('.compteur')?.textContent).toContain('42 produit(s)');
    expect(element().querySelectorAll('tbody tr').length).toBe(1);
  });
  it('conserve une vue vide explicite sans créer de lignes fictives', async () => {
    await charger([]);
    expect(element().querySelector('table')).toBeNull();
    expect(element().textContent).toContain('Aucun produit ne correspond aux filtres appliqués.');
    expect(composant.erreur()).toBe('');
  });
  it('limite le tableau aux quatre colonnes demandées', async () => {
    await charger();
    expect(element().querySelectorAll('colgroup col')).toHaveLength(4);
    expect(element().querySelector('col.col-stock')).toBeNull();
    expect(element().querySelector('col.col-publication')).toBeNull();
    expect(element().querySelector('.table-conteneur')?.getAttribute('tabindex')).toBe('0');
  });

});

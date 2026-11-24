import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { ImagesProduitVendeur } from '../images-produit-vendeur/images-produit-vendeur';
import { StockProduitVendeur } from '../stock-produit-vendeur/stock-produit-vendeur';
import { DetailProduitVendeur } from './detail-produit-vendeur';

describe('Design et raccordements de la fiche produit vendeur', () => {
  let fixture: ComponentFixture<DetailProduitVendeur>;
  let http: HttpTestingController;
  const id = '11111111-1111-4111-8111-111111111111';
  const url = `/api/vendeur/catalogue/produits/${id}/`;
  const secondaire = { id: 'image-1', image: '/media/secondaire.png', texte_alternatif: 'Vue secondaire', ordre_affichage: 0, est_principale: false };
  const principale = { ...secondaire, id: 'image-2', image: '/media/principale.png', texte_alternatif: 'Vue principale', est_principale: true };
  const produit: ProduitVendeur = {
    id, categorie_id: 'categorie-test', categorie_nom: 'Alimentation', reference: 'RIZ-001', nom: 'Riz test',
    description: 'Description du produit.', prix: '15000.00', stock: '10.000', unite_vente: 'sac',
    quantite_minimale: '1.000', pas_quantite: '0.500', seuil_alerte_stock: '2.000',
    publie: false, archive: false, images: [], cree_le: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T17:00:00Z',
  };
  beforeEach(async () => {
    const parametres = new BehaviorSubject(convertToParamMap({ id }));
    await TestBed.configureTestingModule({ imports: [DetailProduitVendeur], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] }).compileComponents();
    vi.spyOn(TestBed.inject(ActivatedRoute), 'paramMap', 'get').mockReturnValue(parametres.asObservable());
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailProduitVendeur);
  });
  afterEach(() => http.verify());
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  async function charger(modifications: Partial<ProduitVendeur> = {}): Promise<void> {
    http.expectOne(url).flush({ ...produit, ...modifications });
    await fixture.whenStable();
  }

  it('affiche la photo principale en tête même si elle n’est pas la première', async () => {
    await charger({ images: [secondaire, principale] });
    const photo = element().querySelector('.photo-principale');
    expect(photo?.getAttribute('src')).toBe('/media/principale.png');
    expect(photo?.getAttribute('alt')).toBe('Vue principale');
  });
  it('utilise la première photo en absence de principale', async () => {
    await charger({ images: [secondaire] });
    expect(element().querySelector('.photo-principale')?.getAttribute('src')).toBe('/media/secondaire.png');
  });
  it('conserve une présentation explicite sans photo', async () => {
    await charger();
    expect(element().textContent).toContain('Aucune photo pour ce produit');
    expect(element().textContent).toContain('Aucune image enregistrée.');
    expect(element().querySelector('.photo-principale')).toBeNull();
  });
  it('présente les trois opérations existantes sans écriture au chargement', async () => {
    await charger();
    expect(element().querySelector('.gestion app-publication-produit-vendeur')).not.toBeNull();
    expect(element().querySelector('.gestion app-stock-produit-vendeur')).not.toBeNull();
    expect(element().querySelector('app-images-produit-vendeur')).not.toBeNull();
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('préserve prix, stock, règles de quantité et description', async () => {
    await charger();
    expect(element().querySelector('.kpi-prix')?.textContent).toBe('15000.00');
    expect(element().querySelector('.kpi-stock')?.textContent).toBe('10.000');
    for (const texte of ['0,5, puis 1, 2, 3', 'Quantité proposée par défaut', '2.000', 'Description du produit.', '13/11/2026 16:00']) {
      expect(element().textContent).toContain(texte);
    }
  });
  it('met à jour le résumé après un ajustement du stock', async () => {
    await charger();
    const stock = fixture.debugElement.query(By.directive(StockProduitVendeur)).componentInstance as StockProduitVendeur;
    stock.quantite.set('2.500');
    stock.preparer();
    stock.confirmer();
    http.expectOne(`${url}stock/`).flush({ ...produit, stock: '12.500' });
    http.expectOne(url).flush({ ...produit, stock: '12.500' });
    await fixture.whenStable();
    expect(element().querySelector('.kpi-stock')?.textContent).toBe('12.500');
  });
  it('met à jour la photo de tête après relecture de la galerie', async () => {
    await charger();
    const images = fixture.debugElement.query(By.directive(ImagesProduitVendeur)).componentInstance as ImagesProduitVendeur;
    images.recharger();
    http.expectOne(url).flush({ ...produit, images: [principale] });
    await fixture.whenStable();
    expect(element().querySelector('.photo-principale')?.getAttribute('src')).toBe('/media/principale.png');
  });
  it('conserve la consultation seule sur un produit archivé', async () => {
    await charger({ archive: true, images: [principale] });
    expect(element().querySelector('form')).toBeNull();
    expect(element().querySelector(`a[href="/vendeur/produits/${id}/modifier"]`)).toBeNull();
    expect(element().textContent).toContain('Ce produit est archivé et ne peut pas être modifié.');
    http.expectNone((requete) => requete.method !== 'GET');
  });
});

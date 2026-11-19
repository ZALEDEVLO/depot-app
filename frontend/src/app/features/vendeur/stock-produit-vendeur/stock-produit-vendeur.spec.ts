import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { StockProduitVendeur } from './stock-produit-vendeur';

describe('StockProduitVendeur', () => {
  let fixture: ComponentFixture<StockProduitVendeur>;
  let composant: StockProduitVendeur;
  let http: HttpTestingController;
  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';
  const url = `/api/vendeur/catalogue/produits/${id}/`;
  const produit: ProduitVendeur = {
    id, categorie_id: 'categorie-1', categorie_nom: 'Riz', reference: 'RIZ-001', nom: 'Riz test',
    description: '', prix: '15000.00', stock: '10.000', unite_vente: 'sac',
    quantite_minimale: '1.000', pas_quantite: '1.000', seuil_alerte_stock: '2.000',
    publie: false, archive: false, images: [],
    cree_le: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T16:00:00Z',
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [StockProduitVendeur], providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StockProduitVendeur);
    composant = fixture.componentInstance;
    fixture.componentRef.setInput('produit', produit);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  it('affiche le stock et ne fait aucune écriture au chargement', () => {
    expect(fixture.nativeElement.textContent).toContain('10.000');
    expect(fixture.nativeElement.textContent).toContain('sac');
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('prépare un ajout sans l’envoyer avant confirmation', () => {
    composant.quantite.set('2,500');
    composant.preparer();
    expect(composant.preparation()?.apres).toBe('12.500');
    http.expectNone(`${url}stock/`);
  });
  it('envoie un seul ajustement puis relit et émet le produit', () => {
    const recu = vi.fn();
    composant.actualise.subscribe(recu);
    composant.quantite.set('2.500');
    composant.preparer();
    composant.confirmer();
    composant.confirmer();
    const requete = http.expectOne(`${url}stock/`);
    expect(requete.request.body).toEqual({ variation: '2.500' });
    requete.flush({ ...produit, stock: '12.500' });
    const actuel = { ...produit, stock: '12.000' };
    http.expectOne(url).flush(actuel);
    expect(recu).toHaveBeenCalledWith(actuel);
    expect(composant.information()).toContain('12.000');
    expect(composant.enCours()).toBe(false);
    expect(composant.quantite()).toBe('');
  });
  it('envoie une variation négative pour le retrait', () => {
    composant.sens.set('retirer');
    composant.quantite.set('1.250');
    composant.preparer();
    composant.confirmer();
    const requete = http.expectOne(`${url}stock/`);
    expect(requete.request.body).toEqual({ variation: '-1.250' });
    requete.flush({ ...produit, stock: '8.750' });
    http.expectOne(url).flush({ ...produit, stock: '8.750' });
  });
  it('annule la confirmation sans appeler l’API', () => {
    composant.quantite.set('1');
    composant.preparer();
    composant.annuler();
    composant.confirmer();
    expect(composant.preparation()).toBeNull();
    http.expectNone(`${url}stock/`);
  });
  it('refuse une quantité nulle ou un retrait excessif', () => {
    composant.quantite.set('0');
    composant.preparer();
    expect(composant.erreur()).toContain('strictement positive');
    composant.sens.set('retirer');
    composant.quantite.set('11');
    composant.preparer();
    expect(composant.erreur()).toContain('dépasse le stock');
    http.expectNone(`${url}stock/`);
  });
  it('invalide la confirmation si la quantité a changé', () => {
    composant.quantite.set('1');
    composant.preparer();
    const champ = fixture.nativeElement.querySelector('#quantite-ajustement-stock') as HTMLInputElement;
    champ.value = '2';
    champ.dispatchEvent(new Event('input'));
    expect(composant.preparation()).toBeNull();
    composant.confirmer();
    http.expectNone(`${url}stock/`);
  });
  it('invalide la confirmation si le stock de la fiche change', async () => {
    composant.quantite.set('1');
    composant.preparer();
    fixture.componentRef.setInput('produit', { ...produit, stock: '8.000' });
    await fixture.whenStable();
    expect(composant.preparation()).toBeNull();
    composant.confirmer();
    http.expectNone(`${url}stock/`);
  });
  it('affiche un refus métier sans répéter l’écriture', () => {
    composant.quantite.set('1');
    composant.preparer();
    composant.confirmer();
    http.expectOne(`${url}stock/`).flush({ variation: ['Ajustement refusé.'] },
      { status: 400, statusText: 'Bad Request' });
    expect(composant.erreur()).toContain('Ajustement refusé.');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.preparation()).toBeNull();
    http.expectNone(url);
  });
  it('bloque après une erreur réseau jusqu’à rechargement', () => {
    composant.quantite.set('1');
    composant.preparer();
    composant.confirmer();
    http.expectOne(`${url}stock/`).error(new ProgressEvent('error'));
    expect(composant.verificationNecessaire()).toBe(true);
    composant.preparer();
    composant.confirmer();
    http.expectNone(`${url}stock/`);
    composant.recharger();
    http.expectOne(url).flush({ ...produit, stock: '11.000' });
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.quantite()).toBe('');
  });
  it('ne renvoie pas un ajustement réussi si la relecture échoue', () => {
    composant.quantite.set('1');
    composant.preparer();
    composant.confirmer();
    http.expectOne(`${url}stock/`).flush({ ...produit, stock: '11.000' });
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.erreur()).toContain('L’ajustement a réussi');
    composant.confirmer();
    http.expectNone(`${url}stock/`);
  });
  it('masque le formulaire et bloque les écritures sur un produit archivé', async () => {
    fixture.componentRef.setInput('produit', { ...produit, archive: true });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    composant.quantite.set('1');
    composant.preparer();
    composant.confirmer();
    http.expectNone(`${url}stock/`);
  });
  it('ne réutilise pas une confirmation sur un autre produit', async () => {
    composant.quantite.set('1');
    composant.preparer();
    fixture.componentRef.setInput('produit', { ...produit, id: autreId });
    await fixture.whenStable();
    expect(composant.preparation()).toBeNull();
    expect(composant.quantite()).toBe('');
    composant.confirmer();
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('conserve le blocage si la vérification du stock échoue', () => {
    composant.verificationNecessaire.set(true);
    composant.recharger();
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.enCours()).toBe(false);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { ImagesProduitVendeur } from './images-produit-vendeur';

describe('ImagesProduitVendeur', () => {
  let fixture: ComponentFixture<ImagesProduitVendeur>;
  let composant: ImagesProduitVendeur;
  let http: HttpTestingController;
  const id = '11111111-1111-4111-8111-111111111111';
  const url = `/api/vendeur/catalogue/produits/${id}/`;
  const image = { id: 'image-1', image: '/media/photo.png', texte_alternatif: 'Sac',
    ordre_affichage: 0, est_principale: true };
  const produit: ProduitVendeur = {
    id, categorie_id: 'categorie-1', categorie_nom: 'Riz', reference: 'RIZ-001', nom: 'Riz test',
    description: '', prix: '15000.00', stock: '10.000', unite_vente: 'sac',
    quantite_minimale: '1.000', pas_quantite: '1.000', seuil_alerte_stock: '2.000',
    publie: false, archive: false, images: [],
    cree_le: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T16:00:00Z',
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ImagesProduitVendeur],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' }] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ImagesProduitVendeur);
    composant = fixture.componentInstance;
    fixture.componentRef.setInput('produit', produit);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());
  function selectionner(fichier = new File(['photo'], 'photo.png', { type: 'image/png' })): void {
    const champ = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(champ, 'files', { value: [fichier], configurable: true });
    champ.dispatchEvent(new Event('change'));
  }
  it('affiche le formulaire et le produit destinataire', () => {
    expect(fixture.nativeElement.textContent).toContain('Aucune image enregistrée.');
    expect(fixture.nativeElement.textContent).toContain('Riz test');
    expect(fixture.nativeElement.querySelector('input[type=file]')).not.toBeNull();
  });
  it('ajoute une photo puis émet la fiche relue', () => {
    const recu = vi.fn();
    composant.actualise.subscribe(recu);
    selectionner();
    composant.ajouter();
    composant.ajouter();
    const ajout = http.expectOne(`${url}images/`);
    expect(ajout.request.method).toBe('POST');
    ajout.flush(image);
    http.expectOne(url).flush({ ...produit, images: [image] });
    expect(recu).toHaveBeenCalledWith({ ...produit, images: [image] });
    expect(composant.fichier()).toBeNull();
    expect(composant.enCours()).toBe(false);
  });
  it('refuse une sélection de plus de 5 Mio sans appel HTTP', () => {
    selectionner(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.png', { type: 'image/png' }));
    composant.ajouter();
    expect(composant.fichier()).toBeNull();
    http.expectNone(`${url}images/`);
  });
  it('conserve la sélection après un refus de validation', () => {
    selectionner();
    composant.ajouter();
    http.expectOne(`${url}images/`).flush({ image: ['Photo invalide.'] },
      { status: 400, statusText: 'Bad Request' });
    expect(composant.erreur()).toContain('Photo invalide.');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.fichier()).not.toBeNull();
    http.expectNone(url);
  });
  it('bloque un nouvel envoi après une erreur réseau jusqu’à relecture', () => {
    selectionner();
    composant.ajouter();
    http.expectOne(`${url}images/`).error(new ProgressEvent('error'));
    expect(composant.verificationNecessaire()).toBe(true);
    composant.ajouter();
    http.expectNone(`${url}images/`);
    composant.recharger();
    http.expectOne(url).flush(produit);
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.fichier()).toBeNull();
  });
  it('ne répète pas une écriture réussie si la relecture échoue', () => {
    selectionner();
    composant.ajouter();
    http.expectOne(`${url}images/`).flush(image);
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.erreur()).toContain('L’opération a réussi');
    composant.ajouter();
    http.expectNone(`${url}images/`);
  });
  it('change l’image principale puis relit la fiche', async () => {
    const secondaire = { ...image, id: 'image-2', est_principale: false };
    fixture.componentRef.setInput('produit', { ...produit, images: [image, secondaire] });
    await fixture.whenStable();
    composant.definirPrincipale('image-2');
    http.expectOne(`${url}images/image-2/principale/`).flush({ ...secondaire, est_principale: true });
    http.expectOne(url).flush({ ...produit, images: [{ ...secondaire, est_principale: true }] });
    expect(composant.information()).toContain('principale');
  });
  it('exige une confirmation puis supprime et relit la fiche', async () => {
    fixture.componentRef.setInput('produit', { ...produit, images: [image] });
    await fixture.whenStable();
    composant.demanderSuppression(image.id);
    http.expectNone(`${url}images/${image.id}/`);
    expect(composant.suppressionDemandee()).toBe(image.id);
    composant.confirmerSuppression();
    http.expectOne(`${url}images/${image.id}/`).flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(url).flush(produit);
    expect(composant.information()).toContain('supprimée');
  });
  it('protège la dernière image d’un produit publié', async () => {
    fixture.componentRef.setInput('produit', { ...produit, publie: true, images: [image] });
    await fixture.whenStable();
    composant.demanderSuppression(image.id);
    composant.confirmerSuppression();
    expect(composant.suppressionDemandee()).toBeNull();
    expect(composant.erreur()).toContain('dernière image');
    http.expectNone(`${url}images/${image.id}/`);
  });
  it('masque le formulaire et bloque les actions sur un produit archivé', async () => {
    fixture.componentRef.setInput('produit', { ...produit, archive: true, images: [image] });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    composant.ajouter();
    composant.definirPrincipale(image.id);
    composant.demanderSuppression(image.id);
    http.expectNone((requete) => requete.method !== 'GET');
  });
});

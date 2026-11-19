import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { PublicationProduitVendeur } from './publication-produit-vendeur';

describe('PublicationProduitVendeur', () => {
  let fixture: ComponentFixture<PublicationProduitVendeur>;
  let composant: PublicationProduitVendeur;
  let http: HttpTestingController;
  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';
  const url = `/api/vendeur/catalogue/produits/${id}/`;
  const image = { id: 'image-1', image: '/media/photo.png', texte_alternatif: 'Sac', ordre_affichage: 0, est_principale: true };
  const produit: ProduitVendeur = {
    id, categorie_id: 'categorie-1', categorie_nom: 'Riz', reference: 'RIZ-001', nom: 'Riz test',
    description: '', prix: '15000.00', stock: '10.000', unite_vente: 'sac',
    quantite_minimale: '1.000', pas_quantite: '1.000', seuil_alerte_stock: '2.000',
    publie: false, archive: false, images: [image],
    cree_le: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T16:00:00Z',
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PublicationProduitVendeur], providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PublicationProduitVendeur);
    composant = fixture.componentInstance;
    fixture.componentRef.setInput('produit', produit);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());
  function boutons(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .map((bouton) => bouton.textContent?.trim() ?? '');
  }

  it('propose publier et archiver sur un produit non publié', () => {
    expect(boutons()).toContain('Publier le produit');
    expect(boutons()).toContain('Archiver le produit');
    expect(boutons()).not.toContain('Masquer le produit');
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('propose masquer au lieu de publier sur un produit publié', async () => {
    fixture.componentRef.setInput('produit', { ...produit, publie: true });
    await fixture.whenStable();
    expect(boutons()).toContain('Masquer le produit');
    expect(boutons()).not.toContain('Publier le produit');
  });
  it('ne propose aucune écriture ni formulaire sur un produit archivé', async () => {
    fixture.componentRef.setInput('produit', { ...produit, archive: true });
    await fixture.whenStable();
    expect(boutons()).toEqual(['Recharger l’état du produit']);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    composant.demander('archiver');
    composant.confirmer();
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('refuse localement de publier sans photo', async () => {
    fixture.componentRef.setInput('produit', { ...produit, images: [] });
    await fixture.whenStable();
    composant.demander('publier');
    composant.confirmer();
    expect(composant.erreur()).toContain('photo');
    expect(composant.confirmation()).toBeNull();
    http.expectNone(`${url}publier/`);
  });
  it('prépare une confirmation sans écrire immédiatement', () => {
    composant.demander('publier');
    expect(composant.confirmation()?.action).toBe('publier');
    http.expectNone(`${url}publier/`);
  });
  it('annule sans appel à l’API', () => {
    composant.demander('archiver');
    composant.annuler();
    composant.confirmer();
    expect(composant.confirmation()).toBeNull();
    http.expectNone(`${url}archiver/`);
  });
  it('publie une seule fois puis émet le produit relu', () => {
    const recu = vi.fn();
    composant.actualise.subscribe(recu);
    composant.demander('publier');
    composant.confirmer();
    composant.confirmer();
    http.expectOne(`${url}publier/`).flush({ ...produit, publie: true });
    const actuel = { ...produit, publie: true, nom: 'Riz actualisé' };
    http.expectOne(url).flush(actuel);
    expect(recu).toHaveBeenCalledWith(actuel);
    expect(composant.enCours()).toBe(false);
    expect(composant.information()).toContain('relu sur le serveur');
  });
  it('masque puis relit le produit', async () => {
    fixture.componentRef.setInput('produit', { ...produit, publie: true });
    await fixture.whenStable();
    composant.demander('masquer');
    composant.confirmer();
    http.expectOne(`${url}masquer/`).flush(produit);
    http.expectOne(url).flush(produit);
    expect(composant.erreur()).toBe('');
  });
  it('avertit de l’absence de désarchivage avant confirmation', async () => {
    composant.demander('archiver');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('aucun désarchivage');
    expect(fixture.nativeElement.textContent).toContain('Le produit n’est pas supprimé');
    http.expectNone(`${url}archiver/`);
  });
  it('archive par POST puis transmet les états archivés à la fiche', () => {
    const recu = vi.fn();
    composant.actualise.subscribe(recu);
    composant.demander('archiver');
    composant.confirmer();
    const archive = { ...produit, archive: true, publie: false };
    http.expectOne(`${url}archiver/`).flush(archive);
    http.expectOne(url).flush(archive);
    expect(recu).toHaveBeenCalledWith(archive);
  });
  it('affiche le refus métier du serveur', () => {
    composant.demander('publier');
    composant.confirmer();
    http.expectOne(`${url}publier/`).flush({ categorie: ['Cette catégorie est désactivée.'] },
      { status: 400, statusText: 'Bad Request' });
    expect(composant.erreur()).toContain('catégorie est désactivée');
    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.confirmation()).toBeNull();
    http.expectNone(url);
  });
  it('bloque après une erreur réseau jusqu’à relecture', () => {
    composant.demander('archiver');
    composant.confirmer();
    http.expectOne(`${url}archiver/`).error(new ProgressEvent('error'));
    expect(composant.verificationNecessaire()).toBe(true);
    composant.demander('archiver');
    composant.confirmer();
    http.expectNone(`${url}archiver/`);
    composant.recharger();
    http.expectOne(url).flush({ ...produit, archive: true, publie: false });
    expect(composant.verificationNecessaire()).toBe(false);
  });
  it('ne répète pas une action réussie après une relecture échouée', () => {
    composant.demander('publier');
    composant.confirmer();
    http.expectOne(`${url}publier/`).flush({ ...produit, publie: true });
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.erreur()).toContain('L’action a réussi');
    composant.demander('publier');
    composant.confirmer();
    http.expectNone(`${url}publier/`);
  });
  it('bloque après un refus de permission sans renouvellement local', () => {
    composant.demander('publier');
    composant.confirmer();
    http.expectOne(`${url}publier/`).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(composant.erreur()).toContain('Accès refusé');
    expect(composant.verificationNecessaire()).toBe(true);
  });
  it('invalide une confirmation lorsque l’état change', async () => {
    composant.demander('publier');
    fixture.componentRef.setInput('produit', { ...produit, publie: true });
    await fixture.whenStable();
    expect(composant.confirmation()).toBeNull();
    composant.confirmer();
    http.expectNone(`${url}publier/`);
  });
  it('ne réutilise pas une confirmation pour un autre produit', async () => {
    composant.demander('archiver');
    fixture.componentRef.setInput('produit', { ...produit, id: autreId });
    await fixture.whenStable();
    expect(composant.confirmation()).toBeNull();
    composant.confirmer();
    http.expectNone((requete) => requete.method !== 'GET');
  });
  it('conserve le blocage si la vérification échoue', () => {
    composant.verificationNecessaire.set(true);
    composant.recharger();
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.enCours()).toBe(false);
  });
});

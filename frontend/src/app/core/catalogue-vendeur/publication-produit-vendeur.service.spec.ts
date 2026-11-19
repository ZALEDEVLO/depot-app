import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ActionPublicationProduit, PublicationProduitVendeurService } from './publication-produit-vendeur.service';

describe('PublicationProduitVendeurService', () => {
  let service: PublicationProduitVendeurService;
  let http: HttpTestingController;
  const base = '/api/vendeur/catalogue/produits/produit-test/';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' }] });
    service = TestBed.inject(PublicationProduitVendeurService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('publie par POST avec un objet vide', async () => {
    const resultat = firstValueFrom(service.executer('produit-test', 'publier'));
    const requete = http.expectOne(`${base}publier/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id: 'produit-test', publie: true });
    expect((await resultat).publie).toBe(true);
  });
  it('masque sur la route dédiée', async () => {
    const resultat = firstValueFrom(service.executer('produit-test', 'masquer'));
    const requete = http.expectOne(`${base}masquer/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id: 'produit-test', publie: false });
    await resultat;
  });
  it('archive sur la route dédiée sans supprimer le produit', async () => {
    const resultat = firstValueFrom(service.executer('produit-test', 'archiver'));
    const requete = http.expectOne(`${base}archiver/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id: 'produit-test', archive: true, publie: false });
    expect((await resultat).archive).toBe(true);
  });
  it('transmet un refus de publication', async () => {
    const resultat = firstValueFrom(service.executer('produit-test', 'publier'));
    const refus = expect(resultat).rejects.toMatchObject({ status: 400 });
    http.expectOne(`${base}publier/`).flush({ categorie: ['Catégorie inactive.'] },
      { status: 400, statusText: 'Bad Request' });
    await refus;
  });
  it('ne répète pas une action après une erreur réseau', async () => {
    const resultat = firstValueFrom(service.executer('produit-test', 'archiver'));
    const refus = expect(resultat).rejects.toMatchObject({ status: 0 });
    http.expectOne(`${base}archiver/`).error(new ProgressEvent('error'));
    await refus;
    http.expectNone(`${base}archiver/`);
  });
  it('refuse une action non prévue sans requête HTTP', async () => {
    await expect(firstValueFrom(service.executer('produit-test', 'supprimer' as ActionPublicationProduit)))
      .rejects.toThrow('non autorisée');
    http.expectNone((requete) => requete.url.startsWith(base));
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { StockProduitVendeurService } from './stock-produit-vendeur.service';

describe('StockProduitVendeurService', () => {
  let service: StockProduitVendeurService;
  let http: HttpTestingController;
  const url = '/api/vendeur/catalogue/produits/produit-test/stock/';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' }] });
    service = TestBed.inject(StockProduitVendeurService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('envoie uniquement variation par POST sur la route stock', async () => {
    const resultat = firstValueFrom(service.ajuster('produit-test', ' 2.500 '));
    const requete = http.expectOne(url);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({ variation: '2.500' });
    requete.flush({ id: 'produit-test', stock: '12.500' });
    expect((await resultat).stock).toBe('12.500');
  });
  it('conserve le signe du retrait', async () => {
    const resultat = firstValueFrom(service.ajuster('produit-test', '-0.001'));
    const requete = http.expectOne(url);
    expect(requete.request.body).toEqual({ variation: '-0.001' });
    requete.flush({ id: 'produit-test', stock: '9.999' });
    await resultat;
  });
  it('transmet un refus de validation', async () => {
    const resultat = firstValueFrom(service.ajuster('produit-test', '-20.000'));
    const refus = expect(resultat).rejects.toMatchObject({ status: 400 });
    http.expectOne(url).flush({ variation: ['Stock insuffisant.'] }, { status: 400, statusText: 'Bad Request' });
    await refus;
  });
  it('ne répète pas un POST après une erreur réseau', async () => {
    const resultat = firstValueFrom(service.ajuster('produit-test', '2.000'));
    const refus = expect(resultat).rejects.toMatchObject({ status: 0 });
    http.expectOne(url).error(new ProgressEvent('error'));
    await refus;
    http.expectNone(url);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { ImagesProduitVendeurService } from './images-produit-vendeur.service';

describe('ImagesProduitVendeurService', () => {
  let service: ImagesProduitVendeurService;
  let http: HttpTestingController;
  const base = '/api/vendeur/catalogue/produits/produit-test/images/';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' }] });
    service = TestBed.inject(ImagesProduitVendeurService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('envoie un multipart sans imposer le Content-Type', async () => {
    const fichier = new File(['photo'], 'photo.png', { type: 'image/png' });
    const resultat = firstValueFrom(service.ajouter('produit-test', fichier, '  Sac de riz  '));
    const requete = http.expectOne(base);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toBeInstanceOf(FormData);
    expect(requete.request.body.get('image').name).toBe('photo.png');
    expect(requete.request.body.get('texte_alternatif')).toBe('Sac de riz');
    expect(requete.request.headers.has('Content-Type')).toBe(false);
    requete.flush({ id: 'image-test' });
    await resultat;
  });
  it('demande le changement d’image principale', async () => {
    const resultat = firstValueFrom(service.definirPrincipale('produit-test', 'image-test'));
    const requete = http.expectOne(`${base}image-test/principale/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id: 'image-test', est_principale: true });
    await resultat;
  });
  it('supprime sur la route exacte et accepte une réponse 204', async () => {
    const resultat = firstValueFrom(service.supprimer('produit-test', 'image-test'));
    const requete = http.expectOne(`${base}image-test/`);
    expect(requete.request.method).toBe('DELETE');
    requete.flush(null, { status: 204, statusText: 'No Content' });
    await resultat;
  });
  it('ne répète pas un ajout après une erreur réseau', async () => {
    const resultat = firstValueFrom(service.ajouter('produit-test', new File(['x'], 'photo.png')));
    const refus = expect(resultat).rejects.toMatchObject({ status: 0 });
    http.expectOne(base).error(new ProgressEvent('error'));
    await refus;
    http.expectNone(base);
  });
});

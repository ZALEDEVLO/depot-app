import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { ApplicationDesktopService } from './application-desktop.service';

describe('Service de distribution Windows', () => {
  let api: ApplicationDesktopService;
  let http: HttpTestingController;
  let auth: { obtenirJetonAcces: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    auth = { obtenirJetonAcces: vi.fn().mockReturnValue('jeton-fictif-de-test') };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' }, { provide: AuthService, useValue: auth }] });
    api = TestBed.inject(ApplicationDesktopService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('consulte la version avec le jeton et les credentials', () => {
    api.consulter().subscribe(v => expect(v.disponible).toBe(false));
    const r = http.expectOne('/api/comptes/application-desktop/');
    expect(r.request.method).toBe('GET');
    expect(r.request.withCredentials).toBe(true);
    expect(r.request.headers.get('Authorization')).toBe('Bearer jeton-fictif-de-test');
    r.flush({ disponible: false });
  });
  it('ne fabrique pas de jeton si aucun acces n’est disponible', () => {
    auth.obtenirJetonAcces.mockReturnValue(null);
    api.consulter().subscribe();
    const r = http.expectOne('/api/comptes/application-desktop/');
    expect(r.request.headers.has('Authorization')).toBe(false);
    r.flush({ disponible: false });
  });
  it('demande le fichier sous forme de blob et sur la route fixe', () => {
    api.telecharger().subscribe();
    const r = http.expectOne('/api/comptes/application-desktop/telecharger/');
    expect(r.request.responseType).toBe('blob');
    expect(r.request.withCredentials).toBe(true);
    r.flush(new Blob(['MZ fixture']));
  });
});

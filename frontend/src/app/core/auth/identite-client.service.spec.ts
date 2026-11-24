import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { UtilisateurConnecte } from './auth.models';
import { IdentiteClientService } from './identite-client.service';

describe('Identité commerciale côté client', () => {
  const client: UtilisateurConnecte = { id: 'client', role: 'CLIENT', nom: 'Nom personnel', email: 'client@example.com' };
  const compte = signal<UtilisateurConnecte | null>(null);
  let service: IdentiteClientService;
  let http: HttpTestingController;
  let version: number;
  const url = '/api/comptes/identite-depot/';
  function reponse(nom = 'NAFORE DIAMA BUSINESS') { return { id: client.id, role: 'CLIENT', depot: { nom_depot: nom, telephone: '770000001', adresse: 'Marche Castors' } }; }
  beforeEach(() => {
    version = 1; compte.set(client);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
      { provide: AuthService, useValue: { utilisateur: compte.asReadonly(), obtenirVersionSession: () => version, obtenirJetonAcces: () => 'access-client' } },
    ] });
    service = TestBed.inject(IdentiteClientService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('charge le nom et les coordonnées commerciales avec authentification', () => {
    service.charger(); const demande = http.expectOne(url);
    expect(demande.request.headers.get('Authorization')).toBe('Bearer access-client');
    expect(demande.request.withCredentials).toBe(true);
    demande.flush(reponse());
    expect(service.nom()).toBe('NAFORE DIAMA BUSINESS');
    expect(service.lignes()).toEqual(['NAFORE DIAMA', 'BUSINESS']);
    expect(service.donnees()?.telephone).toBe('770000001');
    expect(service.nom()).not.toBe(client.nom);
  });
  it('ne double pas une lecture en cours ou déjà terminée', () => {
    service.charger(); service.charger(); http.expectOne(url).flush(reponse());
    service.charger(); http.expectNone(url);
  });
  it('autorise une actualisation explicite du nom', () => {
    service.charger(); http.expectOne(url).flush(reponse());
    service.charger(true); http.expectOne(url).flush(reponse('Nouveau nom'));
    expect(service.nom()).toBe('Nouveau nom');
  });
  it('ne demande rien pour une session anonyme ou vendeur', () => {
    compte.set(null); service.charger();
    compte.set({ ...client, role: 'VENDEUR' }); service.charger();
    http.expectNone(url); expect(service.donnees()).toBeNull();
  });
  it('ignore une réponse reçue après déconnexion', () => {
    service.charger(); const demande = http.expectOne(url);
    compte.set(null); version += 1; demande.flush(reponse());
    expect(service.nom()).toBe(''); expect(service.donnees()).toBeNull();
  });
  it('isole les nouvelles sessions du même client', () => {
    service.charger(); const ancienne = http.expectOne(url);
    compte.set(null); version += 1; compte.set({ ...client });
    service.charger(); const nouvelle = http.expectOne(url);
    nouvelle.flush(reponse('Identité récente')); ancienne.flush(reponse('Ancienne identité'));
    expect(service.nom()).toBe('Identité récente');
  });
  it('refuse une réponse destinée à un autre compte', () => {
    service.charger(); http.expectOne(url).flush({ ...reponse(), id: 'autre' });
    expect(service.donnees()).toBeNull(); expect(service.erreur()).toBe(true);
  });
  it('refuse une réponse sans coordonnées structurées', () => {
    service.charger(); http.expectOne(url).flush({ id: client.id, role: 'CLIENT', depot: { nom_depot: 'Nom seul' } });
    expect(service.donnees()).toBeNull(); expect(service.erreur()).toBe(true);
  });
  it('permet de réessayer après erreur sans inventer de coordonnées', () => {
    service.charger(); http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(service.donnees()).toBeNull(); expect(service.erreur()).toBe(true);
    service.charger(); http.expectOne(url).flush(reponse());
    expect(service.erreur()).toBe(false); expect(service.chargement()).toBe(false);
  });
  it('efface les anciennes coordonnées si le dépôt devient indisponible', () => {
    service.charger(); http.expectOne(url).flush(reponse());
    service.charger(true); http.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(service.donnees()).toBeNull(); expect(service.nom()).toBe('');
  });
});

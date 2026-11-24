import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api.config';
import { TableauBordVendeurService } from './tableau-bord-vendeur.service';

describe('TableauBordVendeurService', () => {
  let api: TableauBordVendeurService;
  let http: HttpTestingController;
  let version: number;
  let access: string | null;
  const role = signal('VENDEUR');
  const url = '/api/vendeur/tableau-de-bord/';
  const donnees = { nombre_clients: 48, nombre_categories: 12, nombre_produits: 86, nombre_commandes_en_attente: 8, nombre_commandes_traitees: 124, commandes_a_traiter: [] };
  beforeEach(() => {
    version = 1; access = 'access'; role.set('VENDEUR');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' },
      { provide: AuthService, useValue: { utilisateur: () => ({ role: role() }), obtenirVersionSession: () => version, obtenirJetonAcces: () => access } },
    ] });
    api = TestBed.inject(TableauBordVendeurService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('lit les valeurs réelles sans filtre ni pagination', async () => {
    const attente = firstValueFrom(api.lire()); const requete = http.expectOne(url);
    expect(requete.request.method).toBe('GET'); expect(requete.request.params.keys()).toEqual([]);
    expect(requete.request.headers.get('Authorization')).toBe('Bearer access');
    expect(requete.request.withCredentials).toBe(true);
    requete.flush(donnees); expect(await attente).toEqual(donnees);
  });
  it('ne charge rien sans jeton', async () => {
    access = null; await expect(firstValueFrom(api.lire())).rejects.toThrow(); http.expectNone(url);
  });
  it('ne charge rien avec un rôle client', async () => {
    role.set('CLIENT'); await expect(firstValueFrom(api.lire())).rejects.toThrow(); http.expectNone(url);
  });
  it('écarte une réponse arrivée après un changement de session', async () => {
    const attente = firstValueFrom(api.lire()); const refus = expect(attente).rejects.toThrow('session a changé');
    version += 1; http.expectOne(url).flush(donnees); await refus;
  });
  it('remonte les erreurs sans fabriquer de compteurs à zéro', async () => {
    const attente = firstValueFrom(api.lire()); const refus = expect(attente).rejects.toMatchObject({ status: 503 });
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' }); await refus;
  });
});

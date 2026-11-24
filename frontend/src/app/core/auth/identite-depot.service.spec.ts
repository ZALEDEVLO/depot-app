import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { UtilisateurConnecte } from './auth.models';
import { IdentiteDepotService, lignesEntreprise } from './identite-depot.service';

describe('Identité du dépôt dans la navigation vendeur', () => {
  let service: IdentiteDepotService;
  let http: HttpTestingController;
  let version: number;
  const vendeur: UtilisateurConnecte = { id: 'vendeur', role: 'VENDEUR', nom: 'Nom personnel', email: 'vendeur@example.com' };
  const compte = signal<UtilisateurConnecte | null>(null);
  const url = '/api/comptes/profil/';
  beforeEach(() => {
    version = 1; compte.set(vendeur);
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
      { provide: AuthService, useValue: {
        utilisateur: compte.asReadonly(), obtenirVersionSession: () => version,
        obtenirJetonAcces: () => 'access-vendeur',
      } },
    ] });
    service = TestBed.inject(IdentiteDepotService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function reponse(nom = 'NAFORE DIAMA BUSINESS') { return { id: vendeur.id, role: vendeur.role, depot: { nom_depot: nom } }; }
  it('charge le nom du dépôt sans utiliser le nom personnel', () => {
    service.charger(); const requete = http.expectOne(url);
    expect(requete.request.headers.get('Authorization')).toBe('Bearer access-vendeur');
    requete.flush(reponse()); expect(service.nom()).toBe('NAFORE DIAMA BUSINESS');
    expect(service.nom()).not.toBe(vendeur.nom); expect(service.lignes()).toEqual(['NAFORE DIAMA', 'BUSINESS']);
  });
  it('ne double pas une lecture en cours ni une identité déjà chargée', () => {
    service.charger(); service.charger(); http.expectOne(url).flush(reponse());
    service.charger(); http.expectNone(url);
  });
  it('actualise immédiatement le nom après un enregistrement', () => {
    service.charger(); http.expectOne(url).flush(reponse());
    service.actualiser(vendeur.id, ' NOUVELLE ENTREPRISE ', version);
    expect(service.nom()).toBe('NOUVELLE ENTREPRISE');
  });
  it('ne laisse pas une ancienne lecture écraser un nom récemment enregistré', () => {
    service.charger(); const requete = http.expectOne(url);
    service.actualiser(vendeur.id, 'Nom récent', version); requete.flush(reponse('Ancien nom'));
    expect(service.nom()).toBe('Nom récent');
  });
  it('ignore une réponse après déconnexion', () => {
    service.charger(); const requete = http.expectOne(url);
    version += 1; compte.set(null); requete.flush(reponse()); expect(service.nom()).toBe('');
  });
  it('ignore une réponse appartenant à un autre compte', () => {
    service.charger(); http.expectOne(url).flush({ ...reponse(), id: 'autre' }); expect(service.nom()).toBe('');
  });
  it('ne charge rien pour le client ou une session anonyme', () => {
    compte.set({ ...vendeur, role: 'CLIENT' }); service.charger();
    compte.set(null); service.charger(); http.expectNone(url);
  });
  it('autorise une nouvelle lecture après une erreur sans inventer de nom', () => {
    service.charger(); http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(service.nom()).toBe(''); expect(service.erreur()).toBe(true);
    service.charger(); http.expectOne(url).flush(reponse()); expect(service.erreur()).toBe(false);
  });
  it('recharge les données après une nouvelle connexion du même vendeur', () => {
    service.charger(); http.expectOne(url).flush(reponse());
    compte.set(null); expect(service.nom()).toBe(''); version += 1; compte.set({ ...vendeur });
    service.charger(); http.expectOne(url).flush(reponse('Nom actualisé')); expect(service.nom()).toBe('Nom actualisé');
  });
  it('répartit les mots sans les couper ni les dupliquer', () => {
    expect(lignesEntreprise('  NAFORE   DIAMA BUSINESS ')).toEqual(['NAFORE DIAMA', 'BUSINESS']);
    expect(lignesEntreprise('NAFORE')).toEqual(['NAFORE', '']);
    expect(lignesEntreprise('')).toEqual(['', '']);
    expect(lignesEntreprise('MON ENTREPRISE').join(' ')).toBe('MON ENTREPRISE');
  });
});

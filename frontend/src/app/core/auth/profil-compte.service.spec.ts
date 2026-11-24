import { IdentiteDepotService } from './identite-depot.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';
import { ProfilCompte, ProfilCompteService } from './profil-compte.service';
import { ECRITURE_COMPTE } from './compte-requete.context';

describe('ProfilCompteService', () => {
  let service: ProfilCompteService;
  let auth: AuthService;
  let http: HttpTestingController;
  const profil: ProfilCompte = { id: 'client-test', nom: 'Client', email: 'client@example.com', role: 'CLIENT', telephone: '771234567', adresse: 'Dakar', depot: { nom_depot: 'Dépôt test' } };
  const base = '/api/comptes/';
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' }] });
    service = TestBed.inject(ProfilCompteService); auth = TestBed.inject(AuthService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  async function connecter(web = false): Promise<void> {
    const identifiants = { email: profil.email, mot_de_passe: 'Secret!42' };
    if (web) {
      const attente = firstValueFrom(auth.connecterWeb(identifiants));
      http.expectOne(base + 'session-web/').flush({ csrf: 'csrf-login' });
      http.expectOne(base + 'session-web/').flush({ access: 'access', csrf: 'csrf-apres', utilisateur: profil });
      await attente;
    } else {
      const attente = firstValueFrom(auth.connecter(identifiants));
      http.expectOne(base + 'mobile/connexion/').flush({ access: 'access', refresh: 'refresh', utilisateur: profil });
      await attente;
    }
  }
  it('charge le profil et actualise le nom du compte en mémoire', async () => {
    await connecter();
    const attente = firstValueFrom(service.lire());
    const requete = http.expectOne(base + 'profil/');
    expect(requete.request.headers.get('Authorization')).toBe('Bearer access');
    requete.flush({ ...profil, nom: 'Nom serveur' });
    expect((await attente).nom).toBe('Nom serveur');
    expect(auth.utilisateur()?.nom).toBe('Nom serveur');
  });
  it('refuse une lecture sans session', async () => {
    await expect(firstValueFrom(service.lire())).rejects.toThrow();
    http.expectNone(base + 'profil/');
  });
  it('envoie seulement les champs autorisés et préserve le secret', async () => {
    await connecter();
    const donnees = { ...profil, nom: ' Client ', telephone: ' 771234567 ', adresse: ' Dakar ', mot_de_passe_actuel: '  Secret!42  ', is_staff: true };
    const attente = firstValueFrom(service.modifier(donnees));
    const requete = http.expectOne(base + 'profil/');
    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.context.get(ECRITURE_COMPTE)).toBe(true);
    expect(requete.request.body).toEqual({ nom: 'Client', email: profil.email, telephone: profil.telephone, adresse: profil.adresse, mot_de_passe_actuel: '  Secret!42  ' });
    http.expectNone(base + 'csrf/');
    requete.flush(profil); await attente;
  });
  it('obtient et transmet le CSRF pour les écritures de session web', async () => {
    await connecter(true);
    const attente = firstValueFrom(service.renommer(' Nouveau dépôt '));
    http.expectOne(base + 'csrf/').flush({ csrfToken: 'csrf-ecriture' });
    const requete = http.expectOne(base + 'depot/');
    expect(requete.request.headers.get('X-CSRFToken')).toBe('csrf-ecriture');
    expect(requete.request.withCredentials).toBe(true);
    expect(requete.request.body).toEqual({ nom_depot: 'Nouveau dépôt' });
    requete.flush(profil); await attente;
  });
  it('ferme l’état local seulement après un changement de mot de passe réussi', async () => {
    await connecter();
    const secret = '  Secret!83  ';
    const donnees = { mot_de_passe_actuel: 'Actuel!42', nouveau_mot_de_passe: secret, confirmation_mot_de_passe: secret };
    const attente = firstValueFrom(service.changerMotDePasse(donnees));
    const requete = http.expectOne(base + 'mot-de-passe/changer/');
    expect(requete.request.body).toEqual(donnees);
    expect(auth.estConnecte()).toBe(true);
    requete.flush({ detail: 'Reconnectez-vous.', reconnexion_requise: true });
    await attente;
    expect(auth.estConnecte()).toBe(false); expect(auth.obtenirJetonAcces()).toBeNull();
    http.expectNone(base + 'mobile/deconnexion/');
  });
  it('conserve la session lors d’un refus de validation du mot de passe', async () => {
    await connecter();
    const attente = firstValueFrom(service.changerMotDePasse({ mot_de_passe_actuel: 'incorrect', nouveau_mot_de_passe: 'Nouveau!42', confirmation_mot_de_passe: 'Nouveau!42' }));
    const refus = expect(attente).rejects.toMatchObject({ status: 400 });
    http.expectOne(base + 'mot-de-passe/changer/').flush({ mot_de_passe_actuel: ['Incorrect.'] }, { status: 400, statusText: 'Bad Request' });
    await refus; expect(auth.estConnecte()).toBe(true);
  });
  it('ne remplace pas le compte après un changement de session', async () => {
    await connecter();
    const attente = firstValueFrom(service.lire());
    const refus = expect(attente).rejects.toThrow('La session a changé');
    const requete = http.expectOne(base + 'profil/');
    auth.fermerSessionLocale(auth.obtenirVersionSession());
    requete.flush(profil); await refus;
    expect(auth.utilisateur()).toBeNull();
  });
  it('refuse un profil appartenant à un autre utilisateur', async () => {
    await connecter();
    const attente = firstValueFrom(service.lire());
    const refus = expect(attente).rejects.toThrow('ne correspond pas');
    http.expectOne(base + 'profil/').flush({ ...profil, id: 'autre' });
    await refus; expect(auth.utilisateur()?.id).toBe(profil.id);
  });
  it('n’envoie pas une écriture si la session change pendant la préparation CSRF', async () => {
    await connecter(true);
    const attente = firstValueFrom(service.renommer('Nom'));
    const refus = expect(attente).rejects.toThrow('La session a changé');
    auth.fermerSessionLocale(auth.obtenirVersionSession());
    http.expectOne(base + 'csrf/').flush({ csrfToken: 'csrf' });
    await refus; http.expectNone(base + 'depot/');
  });
  it('répercute le renommage du dépôt dans la marque vendeur', async () => {
    const vendeur = { ...profil, role: 'VENDEUR' as const };
    const connexion = firstValueFrom(auth.connecter({ email: vendeur.email, mot_de_passe: 'Secret!42' }));
    http.expectOne(base + 'mobile/connexion/').flush({ access: 'access', refresh: 'refresh', utilisateur: vendeur });
    await connexion;
    const attente = firstValueFrom(service.renommer('Entreprise actualisée'));
    http.expectOne(base + 'depot/').flush({ ...vendeur, depot: { nom_depot: 'Entreprise actualisée' } });
    await attente;
    expect(TestBed.inject(IdentiteDepotService).nom()).toBe('Entreprise actualisée');
    expect(auth.utilisateur()?.nom).toBe(profil.nom);
  });

});

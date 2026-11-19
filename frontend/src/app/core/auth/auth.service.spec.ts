import {
  HttpErrorResponse,
  provideHttpClient,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import {
  ReponseConnexion,
  UtilisateurConnecte,
} from './auth.models';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpTesting: HttpTestingController;

  const urlMobile = '/api/comptes/mobile';

  const utilisateur: UtilisateurConnecte = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Awa Diop',
    email: 'awa@example.com',
    role: 'CLIENT',
  };

  const identifiants = {
    email: 'awa@example.com',
    mot_de_passe: 'Client!9-Mangue#72-Kilo',
  };

  const reponseConnexion: ReponseConnexion = {
    access: 'access-initial',
    refresh: 'refresh-initial',
    utilisateur,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    });

    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  async function connecterPourTest(): Promise<void> {
    const resultat = firstValueFrom(
      service.connecter(identifiants),
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/connexion/`,
    );

    requete.flush(reponseConnexion);

    await resultat;
  }

  it('démarre sans utilisateur ni jeton', () => {
    expect(service.utilisateur()).toBeNull();
    expect(service.estConnecte()).toBe(false);
    expect(service.obtenirJetonAcces()).toBeNull();

    httpTesting.expectNone(
      `${urlMobile}/connexion/`,
    );
  });

  it('connecte et conserve la réponse en mémoire', async () => {
    const resultat = firstValueFrom(
      service.connecter(identifiants),
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/connexion/`,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual(identifiants);
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(reponseConnexion);

    expect(await resultat).toEqual(reponseConnexion);
    expect(service.utilisateur()).toEqual(utilisateur);
    expect(service.estConnecte()).toBe(true);
    expect(service.obtenirJetonAcces()).toBe(
      'access-initial',
    );
  });

  it('ne crée pas de connexion après un refus des identifiants', async () => {
    const resultat = firstValueFrom(
      service.connecter(identifiants),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/connexion/`,
    );

    requete.flush(
      { detail: 'Identifiants incorrects.' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    await refus;

    expect(service.estConnecte()).toBe(false);
    expect(service.utilisateur()).toBeNull();
    expect(service.obtenirJetonAcces()).toBeNull();
  });

  it('charge l’utilisateur avec le jeton d’accès', async () => {
    await connecterPourTest();

    const utilisateurActualise: UtilisateurConnecte = {
      ...utilisateur,
      nom: 'Awa Diop Actualisée',
    };

    const resultat = firstValueFrom(
      service.chargerUtilisateur(),
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/moi/`,
    );

    expect(requete.request.method).toBe('GET');
    expect(
      requete.request.headers.get('Authorization'),
    ).toBe('Bearer access-initial');

    requete.flush(utilisateurActualise);

    expect(await resultat).toEqual(utilisateurActualise);
    expect(service.utilisateur()).toEqual(
      utilisateurActualise,
    );
  });

  it('refuse de charger l’utilisateur sans jeton', async () => {
    await expect(
      firstValueFrom(service.chargerUtilisateur()),
    ).rejects.toThrow('Aucun jeton d’accès disponible.');

    httpTesting.expectNone(
      `${urlMobile}/moi/`,
    );
  });

  it('renouvelle et utilise ensuite le nouveau refresh', async () => {
    await connecterPourTest();

    const premierResultat = firstValueFrom(
      service.renouvelerJetons(),
    );

    const premiereRequete = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    expect(premiereRequete.request.method).toBe('POST');
    expect(premiereRequete.request.body).toEqual({
      refresh: 'refresh-initial',
    });
    expect(
      premiereRequete.request.headers.has('Authorization'),
    ).toBe(false);

    const nouveauxJetons = {
      access: 'access-renouvele',
      refresh: 'refresh-renouvele',
    };

    premiereRequete.flush(nouveauxJetons);

    expect(await premierResultat).toEqual(nouveauxJetons);
    expect(service.obtenirJetonAcces()).toBe(
      'access-renouvele',
    );
    expect(service.utilisateur()).toEqual(utilisateur);

    const secondResultat = firstValueFrom(
      service.renouvelerJetons(),
    );

    const secondeRequete = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    expect(secondeRequete.request.body).toEqual({
      refresh: 'refresh-renouvele',
    });

    secondeRequete.flush({
      access: 'access-suivant',
      refresh: 'refresh-suivant',
    });

    await secondResultat;

    expect(service.obtenirJetonAcces()).toBe(
      'access-suivant',
    );
  });

  it('refuse le renouvellement sans refresh disponible', async () => {
    await expect(
      firstValueFrom(service.renouvelerJetons()),
    ).rejects.toThrow(
      'Aucun jeton de renouvellement disponible.',
    );

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });

  it('efface la connexion si le renouvellement est refusé', async () => {
    await connecterPourTest();

    const resultat = firstValueFrom(
      service.renouvelerJetons(),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    requete.flush(
      { detail: 'Jeton invalide.' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    await refus;

    expect(service.utilisateur()).toBeNull();
    expect(service.obtenirJetonAcces()).toBeNull();
    expect(service.estConnecte()).toBe(false);
  });

  it('conserve l’état lors d’une erreur serveur au renouvellement', async () => {
    await connecterPourTest();

    const resultat = firstValueFrom(
      service.renouvelerJetons(),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    requete.flush(
      { detail: 'Service indisponible.' },
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await refus;

    expect(service.estConnecte()).toBe(true);
    expect(service.obtenirJetonAcces()).toBe(
      'access-initial',
    );
    expect(service.utilisateur()).toEqual(utilisateur);
  });

  it('déconnecte localement et envoie les jetons au serveur', async () => {
    await connecterPourTest();

    const resultat = firstValueFrom(
      service.deconnecter(),
    );

    expect(service.estConnecte()).toBe(false);
    expect(service.utilisateur()).toBeNull();
    expect(service.obtenirJetonAcces()).toBeNull();

    const requete = httpTesting.expectOne(
      `${urlMobile}/deconnexion/`,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      refresh: 'refresh-initial',
    });
    expect(
      requete.request.headers.get('Authorization'),
    ).toBe('Bearer access-initial');

    requete.flush({
      detail: 'Déconnexion mobile réussie.',
    });

    expect(await resultat).toEqual({
      detail: 'Déconnexion mobile réussie.',
    });
  });

  it('déconnecte sans requête si aucun jeton n’est présent', async () => {
    const resultat = await firstValueFrom(
      service.deconnecter(),
    );

    expect(resultat.detail).toBe(
      'Aucune connexion locale active.',
    );
    expect(service.estConnecte()).toBe(false);

    httpTesting.expectNone(
      `${urlMobile}/deconnexion/`,
    );
  });

  it('reste déconnecté localement si la déconnexion serveur échoue', async () => {
    await connecterPourTest();

    const resultat = firstValueFrom(
      service.deconnecter(),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/deconnexion/`,
    );

    requete.flush(
      { detail: 'Jeton d’accès expiré.' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    await refus;

    expect(service.estConnecte()).toBe(false);
    expect(service.utilisateur()).toBeNull();
    expect(service.obtenirJetonAcces()).toBeNull();
  });
});

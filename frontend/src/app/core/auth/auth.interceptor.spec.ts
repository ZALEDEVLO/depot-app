import { HttpContext } from '@angular/common/http';
import { ECRITURE_COMPTE } from './compte-requete.context';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let auth: AuthService;

  const urlMobile = '/api/comptes/mobile';
  const urlProduits = '/api/catalogue/produits/';
  const urlCategories = '/api/catalogue/categories/';

  const nouveauxJetons = {
    access: 'access-nouveau',
    refresh: 'refresh-nouveau',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([authInterceptor]),
        ),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  async function connecter(): Promise<void> {
    const resultat = firstValueFrom(
      auth.connecter({
        email: 'awa@example.com',
        mot_de_passe: 'Client!9-Mangue#72-Kilo',
      }),
    );

    const requete = httpTesting.expectOne(
      `${urlMobile}/connexion/`,
    );

    requete.flush({
      access: 'access-initial',
      refresh: 'refresh-initial',
      utilisateur: {
        id: '11111111-1111-4111-8111-111111111111',
        nom: 'Awa Diop',
        email: 'awa@example.com',
        role: 'CLIENT',
      },
    });

    await resultat;
  }

  function refuserAvec401(url: string): void {
    httpTesting.expectOne(url).flush(
      { code: 'token_not_valid' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );
  }

  function terminerRenouvellement(): void {
    const requete = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    expect(requete.request.body).toEqual({
      refresh: 'refresh-initial',
    });
    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(nouveauxJetons);
  }

  it('ajoute le jeton aux requêtes de notre API', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );

    const requete = httpTesting.expectOne(urlProduits);

    expect(
      requete.request.headers.get('Authorization'),
    ).toBe('Bearer access-initial');

    requete.flush({ results: [] });

    expect(await resultat).toEqual({ results: [] });
  });

  it('n’ajoute pas le jeton à une autre origine', async () => {
    await connecter();

    const url = 'https://exemple.invalid/api/produits/';
    const resultat = firstValueFrom(http.get(url));

    const requete = httpTesting.expectOne(url);

    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush({});
    await resultat;
  });

  it('n’ajoute pas le jeton à un chemin voisin de /api', async () => {
    await connecter();

    const url = '/api-externe/produits/';
    const resultat = firstValueFrom(http.get(url));

    const requete = httpTesting.expectOne(url);

    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush({});
    await resultat;
  });

  it('laisse passer une requête anonyme sans renouvellement', async () => {
    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    const requete = httpTesting.expectOne(urlProduits);

    expect(
      requete.request.headers.has('Authorization'),
    ).toBe(false);

    requete.flush(
      {},
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    await refus;

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });

  it('ignore les trois routes techniques mobiles', async () => {
    await connecter();

    for (const route of [
      'connexion',
      'renouvellement',
      'deconnexion',
    ]) {
      const url = `${urlMobile}/${route}/`;
      const resultat = firstValueFrom(
        http.post(url, {}),
      );
      const refus = expect(resultat).rejects.toBeInstanceOf(
        HttpErrorResponse,
      );

      const requete = httpTesting.expectOne(url);

      expect(
        requete.request.headers.has('Authorization'),
      ).toBe(false);

      requete.flush(
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
        },
      );

      await refus;

      httpTesting.expectNone(
        `${urlMobile}/renouvellement/`,
      );
    }
  });

  it('exclut les routes de session web du Bearer et du renouvellement mobile', async () => {
    await connecter();
    expect(auth.obtenirJetonAcces()).toBe('access-initial');

    const baseWeb = '/api/comptes/session-web/';
    const csrf = 'csrf-test';

    const preparation = firstValueFrom(http.get(baseWeb));
    const requetePreparation = httpTesting.expectOne({
      method: 'GET',
      url: baseWeb,
    });

    expect(
      requetePreparation.request.headers.has('Authorization'),
    ).toBe(false);

    requetePreparation.flush({ csrf });
    await preparation;

    const options = { headers: { 'X-CSRFToken': csrf } };

    const connexion = firstValueFrom(
      http.post(baseWeb, {}, options),
    );
    const requeteConnexion = httpTesting.expectOne({
      method: 'POST',
      url: baseWeb,
    });

    expect(
      requeteConnexion.request.headers.has('Authorization'),
    ).toBe(false);
    expect(
      requeteConnexion.request.headers.get('X-CSRFToken'),
    ).toBe(csrf);

    requeteConnexion.flush({
      access: 'access-web-test',
      utilisateur: { role: 'CLIENT' },
      csrf: 'csrf-apres-connexion',
    });
    await connexion;

    const urlRestauration = `${baseWeb}restaurer/`;
    const restauration = firstValueFrom(
      http.post(urlRestauration, {}, options),
    );
    const refus = expect(restauration).rejects.toMatchObject({
      status: 401,
      error: { code: 'session_absente_ou_invalide' },
    });

    const requeteRestauration = httpTesting.expectOne({
      method: 'POST',
      url: urlRestauration,
    });

    expect(
      requeteRestauration.request.headers.has('Authorization'),
    ).toBe(false);
    expect(
      requeteRestauration.request.headers.get('X-CSRFToken'),
    ).toBe(csrf);

    requeteRestauration.flush(
      { code: 'session_absente_ou_invalide' },
      { status: 401, statusText: 'Unauthorized' },
    );

    httpTesting.expectNone(`${urlMobile}/renouvellement/`);
    await refus;

    const urlDeconnexion = `${baseWeb}deconnexion/`;
    const deconnexion = firstValueFrom(
      http.post(urlDeconnexion, {}, options),
    );
    const requeteDeconnexion = httpTesting.expectOne({
      method: 'POST',
      url: urlDeconnexion,
    });

    expect(
      requeteDeconnexion.request.headers.has('Authorization'),
    ).toBe(false);
    expect(
      requeteDeconnexion.request.headers.get('X-CSRFToken'),
    ).toBe(csrf);

    requeteDeconnexion.flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    await deconnexion;

    httpTesting.expectNone(`${urlMobile}/renouvellement/`);
  });

  it('renouvelle après un 401 puis rejoue la requête', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );

    refuserAvec401(urlProduits);
    terminerRenouvellement();

    const reprise = httpTesting.expectOne(urlProduits);

    expect(
      reprise.request.headers.get('Authorization'),
    ).toBe('Bearer access-nouveau');

    reprise.flush({ results: [] });

    expect(await resultat).toEqual({ results: [] });
    expect(auth.obtenirJetonAcces()).toBe(
      'access-nouveau',
    );
  });

  it('ne renouvelle pas sur un refus métier 403', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    httpTesting.expectOne(urlProduits).flush(
      { detail: 'Dépôt suspendu.' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await refus;

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
    expect(auth.estConnecte()).toBe(true);
  });

  it('renouvelle sur un 403 explicitement token_not_valid', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );

    httpTesting.expectOne(urlProduits).flush(
      { code: 'token_not_valid' },
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    terminerRenouvellement();

    httpTesting.expectOne(urlProduits).flush({
      results: [],
    });

    expect(await resultat).toEqual({ results: [] });
  });

  it('efface l’état et ne rejoue pas si le refresh est refusé', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    refuserAvec401(urlProduits);

    httpTesting
      .expectOne(`${urlMobile}/renouvellement/`)
      .flush(
        { code: 'token_not_valid' },
        {
          status: 401,
          statusText: 'Unauthorized',
        },
      );

    await refus;

    expect(auth.estConnecte()).toBe(false);
    expect(auth.obtenirJetonAcces()).toBeNull();
    httpTesting.expectNone(urlProduits);
  });

  it('ne renouvelle pas une deuxième fois si la reprise échoue', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    refuserAvec401(urlProduits);
    terminerRenouvellement();

    refuserAvec401(urlProduits);

    await refus;

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });

  it('partage un renouvellement entre deux requêtes simultanées', async () => {
    await connecter();

    const produits = firstValueFrom(
      http.get(urlProduits),
    );
    const categories = firstValueFrom(
      http.get(urlCategories),
    );

    refuserAvec401(urlProduits);
    refuserAvec401(urlCategories);

    terminerRenouvellement();

    const repriseProduits =
      httpTesting.expectOne(urlProduits);
    const repriseCategories =
      httpTesting.expectOne(urlCategories);

    for (const requete of [
      repriseProduits,
      repriseCategories,
    ]) {
      expect(
        requete.request.headers.get('Authorization'),
      ).toBe('Bearer access-nouveau');

      requete.flush({ results: [] });
    }

    await Promise.all([produits, categories]);

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });

  it('réutilise le nouveau jeton pour un ancien refus arrivé tard', async () => {
    await connecter();

    const produits = firstValueFrom(
      http.get(urlProduits),
    );
    const categories = firstValueFrom(
      http.get(urlCategories),
    );

    refuserAvec401(urlProduits);
    terminerRenouvellement();

    httpTesting.expectOne(urlProduits).flush({
      results: [],
    });

    refuserAvec401(urlCategories);

    const reprise =
      httpTesting.expectOne(urlCategories);

    expect(
      reprise.request.headers.get('Authorization'),
    ).toBe('Bearer access-nouveau');

    reprise.flush({ results: [] });

    await Promise.all([produits, categories]);

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });

  it('ne rétablit pas la connexion après une déconnexion pendant le refresh', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toThrow(
      'La session a changé pendant la requête.',
    );

    refuserAvec401(urlProduits);

    const renouvellement = httpTesting.expectOne(
      `${urlMobile}/renouvellement/`,
    );

    const deconnexion = firstValueFrom(
      auth.deconnecter(),
    );

    const requeteDeconnexion = httpTesting.expectOne(
      `${urlMobile}/deconnexion/`,
    );

    expect(
      requeteDeconnexion.request.headers.get('Authorization'),
    ).toBe('Bearer access-initial');

    requeteDeconnexion.flush({
      detail: 'Déconnexion mobile réussie.',
    });

    await deconnexion;

    renouvellement.flush(nouveauxJetons);

    await refus;

    expect(auth.estConnecte()).toBe(false);
    expect(auth.obtenirJetonAcces()).toBeNull();
    httpTesting.expectNone(urlProduits);
  });

  it('ne tente pas de renouvellement sur une erreur serveur 503', async () => {
    await connecter();

    const resultat = firstValueFrom(
      http.get(urlProduits),
    );
    const refus = expect(resultat).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    httpTesting.expectOne(urlProduits).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await refus;

    expect(auth.estConnecte()).toBe(true);

    httpTesting.expectNone(
      `${urlMobile}/renouvellement/`,
    );
  });
  it('ne renouvelle ni ne rejoue une écriture sensible du compte', async () => {
    await connecter();
    const resultat = firstValueFrom(http.post(urlProduits, {}, {
      context: new HttpContext().set(ECRITURE_COMPTE, true),
    }));
    const refus = expect(resultat).rejects.toMatchObject({ status: 401 });
    httpTesting.expectOne(urlProduits).flush({ code: 'token_not_valid' }, { status: 401, statusText: 'Unauthorized' });
    await refus;
    httpTesting.expectNone(`${urlMobile}/renouvellement/`);
    httpTesting.expectNone(urlProduits);
  });

});

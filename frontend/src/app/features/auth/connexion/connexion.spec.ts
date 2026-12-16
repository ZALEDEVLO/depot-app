import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import { API_BASE_URL } from '../../../core/config/api.config';
import { AuthService } from '../../../core/auth/auth.service';

import { Connexion } from './connexion';

describe('Connexion', () => {
  let fixture: ComponentFixture<Connexion>;
  let composant: Connexion;
  let httpTesting: HttpTestingController;
  let auth: AuthService;

  const urlConnexion =
    '/api/comptes/session-web/';

  const urlDeconnexion =
    '/api/comptes/session-web/deconnexion/';

  const reponseConnexion = {
    access: 'access-test',
    csrf: 'csrf-apres-connexion',
    utilisateur: {
      id: '11111111-1111-4111-8111-111111111111',
      nom: 'Awa Diop',
      email: 'awa@example.com',
      role: 'CLIENT',
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Connexion],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Connexion);
    composant = fixture.componentInstance;
    composant.choisirMode('email');

    httpTesting = TestBed.inject(
      HttpTestingController,
    );
    auth = TestBed.inject(AuthService);

    await fixture.whenStable();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function remplirFormulaire(
    email = 'awa@example.com',
    motDePasse = 'Client!9-Mangue#72-Kilo',
  ): void {
    composant.formulaire.patchValue({
      email,
      mot_de_passe: motDePasse,
    });
  }

  function preparerCsrf(): void {
    httpTesting.expectOne({ method: 'GET', url: urlConnexion })
      .flush({ csrf: 'csrf-test' });
  }

  async function connecterPourTest(): Promise<void> {
    remplirFormulaire();

    composant.connecter();
    preparerCsrf();

    httpTesting
      .expectOne(urlConnexion)
      .flush(reponseConnexion);

    await fixture.whenStable();
    await chargerProfil();
  }

  async function chargerProfil(): Promise<void> {
    httpTesting.expectOne('/api/comptes/profil/').flush({
      ...reponseConnexion.utilisateur, telephone: '771234567', adresse: 'Dakar',
      depot: { nom_depot: 'Dépôt test' },
    });
    await fixture.whenStable();
    httpTesting.expectOne('/api/comptes/identite-depot/').flush({
      id: reponseConnexion.utilisateur.id, role: 'CLIENT',
      depot: { nom_depot: 'Dépôt test', telephone: '770000001', adresse: 'Adresse du dépôt' },
    });
    await fixture.whenStable();
    httpTesting.expectOne('/api/comptes/application-android/').flush({ disponible: false });
    await fixture.whenStable();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche les champs de connexion', () => {
    expect(
      element().querySelector('input[type="email"]'),
    ).not.toBeNull();

    expect(
      element().querySelector('input[type="password"]'),
    ).not.toBeNull();

    expect(
      element().querySelector('button[type="submit"]')
        ?.textContent,
    ).toContain('Se connecter');
  });

  it('refuse un formulaire vide et affiche les validations', async () => {
    composant.connecter();

    await fixture.whenStable();

    expect(
      composant.formulaire.controls.email.touched,
    ).toBe(true);

    expect(
      composant.formulaire.controls.mot_de_passe.touched,
    ).toBe(true);

    expect(element().textContent).toContain(
      'L’adresse e-mail est obligatoire.',
    );
    expect(element().textContent).toContain(
      'Le mot de passe est obligatoire.',
    );

    httpTesting.expectNone(urlConnexion);
  });

  it('refuse une adresse e-mail invalide', async () => {
    remplirFormulaire('adresse-invalide');

    composant.connecter();

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Saisissez une adresse e-mail valide.',
    );

    httpTesting.expectNone(urlConnexion);
  });

  it('normalise l’e-mail, préserve le mot de passe et bloque les doubles envois', async () => {
    remplirFormulaire(
      '  awa@example.com  ',
      '  MotDePasseAvecEspaces!42  ',
    );

    composant.connecter();
    composant.connecter();
    preparerCsrf();

    const requete = httpTesting.expectOne(
      urlConnexion,
    );

    expect(requete.request.method).toBe('POST');
    expect(requete.request.headers.get('X-CSRFToken')).toBe('csrf-test');
    expect(requete.request.body).toEqual({
      email: 'awa@example.com',
      mot_de_passe: '  MotDePasseAvecEspaces!42  ',
    });

    expect(composant.enCours()).toBe(true);

    await fixture.whenStable();

    const bouton =
      element().querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );

    expect(bouton?.disabled).toBe(true);

    requete.flush(reponseConnexion);

    await fixture.whenStable();
    await chargerProfil();

    expect(composant.enCours()).toBe(false);
    expect(
      composant.formulaire.controls.mot_de_passe.value,
    ).toBe('');
  });

  it('affiche l’utilisateur après une connexion réussie', async () => {
    await connecterPourTest();

    expect(auth.estConnecte()).toBe(true);

    expect(element().textContent).toContain(
      'Connexion réussie.',
    );
    expect(element().textContent).toContain('Awa Diop');
    expect(element().textContent).toContain(
      'awa@example.com',
    );
    expect(element().textContent).toContain('CLIENT');
    expect(element().textContent).toContain(
      'Se déconnecter',
    );

    expect(
      element().querySelector('form'),
    ).toBeNull();
  });

  it('affiche le refus des identifiants et permet de réessayer', async () => {
    remplirFormulaire();

    composant.connecter();
    preparerCsrf();

    httpTesting.expectOne(urlConnexion).flush(
      { detail: 'Identifiants incorrects.' },
      {
        status: 401,
        statusText: 'Unauthorized',
      },
    );

    await fixture.whenStable();

    expect(auth.estConnecte()).toBe(false);
    expect(composant.enCours()).toBe(false);

    expect(
      element().querySelector('[role="alert"]')
        ?.textContent,
    ).toContain(
      'Identifiant ou mot de passe incorrect.',
    );

    const bouton =
      element().querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );

    expect(bouton?.disabled).toBe(false);
  });

  it('affiche une erreur lorsque le serveur est injoignable', async () => {
    remplirFormulaire();

    composant.connecter();
    preparerCsrf();

    httpTesting
      .expectOne(urlConnexion)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Impossible de joindre le serveur.',
    );
    expect(composant.enCours()).toBe(false);
    expect(auth.estConnecte()).toBe(false);
  });

  it('déconnecte et réaffiche le formulaire', async () => {
    await connecterPourTest();

    composant.deconnecter();
    preparerCsrf();

    const requete = httpTesting.expectOne(
      urlDeconnexion,
    );

    expect(requete.request.body).toEqual({});
    expect(requete.request.headers.has('Authorization')).toBe(false);
    expect(requete.request.headers.get('X-CSRFToken')).toBe('csrf-test');
    requete.flush(null, { status: 204, statusText: 'No Content' });

    await fixture.whenStable();

    expect(auth.estConnecte()).toBe(false);
    expect(element().querySelector('form')).not.toBeNull();
    expect(element().textContent).toContain(
      'Vous êtes déconnecté.',
    );
  });

  it('signale une déconnexion serveur non confirmée sans rétablir la connexion', async () => {
    await connecterPourTest();

    composant.deconnecter();
    preparerCsrf();

    httpTesting.expectOne(urlDeconnexion).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    expect(auth.estConnecte()).toBe(false);
    expect(auth.obtenirJetonAcces()).toBeNull();

    expect(element().textContent).toContain(
      'Vous êtes déconnecté sur cet appareil',
    );
    expect(element().textContent).toContain(
      'n’a pas pu être confirmée.',
    );
    expect(element().querySelector('form')).not.toBeNull();
  });

  it('affiche un message adapté à une limitation des tentatives', async () => {
    remplirFormulaire();

    composant.connecter();
    preparerCsrf();

    httpTesting.expectOne(urlConnexion).flush(
      {},
      {
        status: 429,
        statusText: 'Too Many Requests',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Trop de tentatives.',
    );
    expect(composant.enCours()).toBe(false);
  });
});

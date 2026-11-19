import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import { BehaviorSubject } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api.config';
import { DetailClientVendeur } from './detail-client-vendeur';

describe('Design de la fiche client vendeur', () => {
  let fixture: ComponentFixture<DetailClientVendeur>;
  let composant: DetailClientVendeur;
  let httpTesting: HttpTestingController;

  let parametres:
    BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';

  const url = `/api/vendeur/clients/${id}/`;

  const client = {
    id,
    nom: 'Awa Diop',
    email: 'awa@example.com',
    telephone: '771111111',
    adresse: 'Rufisque',
    compte_actif: true,
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T17:00:00Z',
  };

  beforeEach(async () => {
    parametres = new BehaviorSubject(
      convertToParamMap({ id }),
    );

    await TestBed.configureTestingModule({
      imports: [DetailClientVendeur],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    const route = TestBed.inject(ActivatedRoute);

    vi.spyOn(route, 'paramMap', 'get').mockReturnValue(
      parametres.asObservable(),
    );

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailClientVendeur);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function charger(contenu = client): Promise<void> {
    httpTesting.expectOne(url).flush(contenu);
    await fixture.whenStable();
  }

  function actualisation(): HTMLButtonElement {
    return element().querySelector<HTMLButtonElement>('button')!;
  }

  it('regroupe les six informations dans deux blocs correctement nommés', async () => {
    await charger();
    expect(element().querySelector('#titre-fiche-client')?.textContent).toBe('Fiche client');
    expect(element().querySelector('#nom-client')?.textContent).toBe(client.nom);
    expect(element().querySelectorAll('.grille-fiche > section')).toHaveLength(2);
    expect(Array.from(element().querySelectorAll('.coordonnees dt')).map((e) => e.textContent)).toEqual(['E-mail', 'Téléphone', 'Adresse']);
    expect(Array.from(element().querySelectorAll('.profil dt')).map((e) => e.textContent)).toEqual(['Compte utilisateur', 'Création du profil client', 'Modification du profil client']);
    expect(element().querySelectorAll('dt')).toHaveLength(6);
    for (const valeur of [client.email, client.telephone, client.adresse]) expect(element().querySelector('.coordonnees')?.textContent).toContain(valeur);
    expect(element().querySelector('.statut-compte')?.textContent).toBe('Actif');
  });

  it('conserve le retour à la liste et la consultation uniquement sans formulaire ou action métier', async () => {
    await charger();
    expect(element().querySelector('a[href="/vendeur/clients"]')?.textContent).toContain('Retour à Mes clients');
    expect(element().querySelector('.note-lecture')?.textContent).toBe('Cette fiche est disponible en consultation uniquement.');
    expect(element().querySelector('form')).toBeNull();
    expect(element().querySelectorAll('button')).toHaveLength(1);
    expect(actualisation().textContent?.trim()).toBe('Actualiser la fiche');
    expect(actualisation().disabled).toBe(false);
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('affiche un compte inactif et une adresse absente sans les inventer', async () => {
    await charger({ ...client, compte_actif: false, adresse: '' });
    expect(element().querySelector('.statut-compte.inactif')?.textContent).toBe('Inactif');
    expect(element().querySelector('.coordonnees .texte')?.textContent?.trim()).toBe('Non renseignée');
    expect(element().querySelectorAll('.statut-compte')).toHaveLength(1);
    expect(element().querySelector('input')).toBeNull();
  });

  it('convertit explicitement les deux dates en UTC et conserve leur libellé', async () => {
    await charger({ ...client, cree_le: '2026-11-13T16:00:00+03:00', modifie_le: '2026-11-13T17:00:00+03:00' });
    const dates = Array.from(element().querySelectorAll('.date')).map((d) => d.textContent?.trim());
    expect(dates).toEqual(['13/11/2026 13:00 UTC', '13/11/2026 14:00 UTC']);
    expect(element().querySelector('.profil')?.textContent).toContain('Création du profil client');
    expect(element().querySelector('.profil')?.textContent).toContain('Modification du profil client');
  });

  it('présente le chargement sans afficher une ancienne fiche et bloque les lectures simultanées', async () => {
    await fixture.whenStable();
    expect(element().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(element().querySelector('[role="status"]')?.textContent).toContain('Chargement de la fiche client');
    expect(element().querySelector('.carte')).toBeNull();
    expect(actualisation().disabled).toBe(true);
    composant.actualiser();
    await charger();
    expect(element().querySelector('[aria-busy="false"]')).not.toBeNull();
    expect(element().querySelector('.carte')).not.toBeNull();
  });

  it('actualise la même fiche depuis le bouton sans envoyer de modification', async () => {
    await charger();
    actualisation().click();
    await fixture.whenStable();
    expect(actualisation().disabled).toBe(true);
    expect(element().querySelector('.carte')).toBeNull();
    const requete = httpTesting.expectOne(url);
    expect(requete.request.method).toBe('GET');
    actualisation().click();
    composant.actualiser();
    httpTesting.expectNone(url);
    requete.flush({ ...client, adresse: 'Nouvelle adresse renvoyée' });
    await fixture.whenStable();
    expect(actualisation().disabled).toBe(false);
    expect(element().querySelector('.coordonnees .texte')?.textContent).toContain('Nouvelle adresse renvoyée');
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('affiche un refus d’accès puis permet une nouvelle lecture depuis le bouton', async () => {
    httpTesting.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Accès refusé.');
    expect(element().querySelector('.carte')).toBeNull();
    expect(actualisation().disabled).toBe(false);
    actualisation().click();
    await charger();
    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(element().querySelector('#nom-client')?.textContent).toBe(client.nom);
  });

  it('garde le retour disponible et désactive l’actualisation après un identifiant invalide', async () => {
    await charger();
    parametres.next(convertToParamMap({ id: 'invalide' }));
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('L’identifiant du client est invalide.');
    expect(element().querySelector('.carte')).toBeNull();
    expect(actualisation().disabled).toBe(true);
    expect(element().querySelector('a[href="/vendeur/clients"]')).not.toBeNull();
    actualisation().click();
    composant.actualiser();
    httpTesting.expectNone((r) => r.url.startsWith('/api/vendeur/clients/'));
  });
});

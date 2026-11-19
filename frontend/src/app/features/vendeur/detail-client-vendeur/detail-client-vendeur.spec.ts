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

describe('DetailClientVendeur', () => {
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

  it('affiche le chargement puis les informations du client', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement de la fiche client',
    );

    httpTesting.expectOne(url).flush(client);

    await fixture.whenStable();

    const texte = element().textContent;

    expect(texte).toContain('Awa Diop');
    expect(texte).toContain('awa@example.com');
    expect(texte).toContain('771111111');
    expect(texte).toContain('Rufisque');
    expect(texte).toContain('13/11/2026 16:00');
    expect(texte).toContain('13/11/2026 17:00');
    expect(texte).toContain('Actif');
  });

  it('affiche un compte inactif et une adresse absente', async () => {
    httpTesting.expectOne(url).flush({
      ...client,
      compte_actif: false,
      adresse: '',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain('Inactif');
    expect(element().textContent).toContain('Non renseignée');
    expect(element().querySelector('form')).toBeNull();
  });

  it('affiche une ressource introuvable et permet de réessayer', async () => {
    httpTesting.expectOne(url).flush(
      {},
      { status: 404, statusText: 'Not Found' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'introuvable ou inaccessible',
    );

    composant.actualiser();

    httpTesting.expectOne(url).flush(client);

    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
    expect(composant.client()?.nom).toBe('Awa Diop');
  });

  it('affiche un accès refusé', async () => {
    httpTesting.expectOne(url).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Accès refusé.');
    expect(composant.client()).toBeNull();
  });

  it('annule la lecture précédente quand la route change', async () => {
    const ancienneLecture = httpTesting.expectOne(url);

    parametres.next(convertToParamMap({ id: autreId }));

    expect(ancienneLecture.cancelled).toBe(true);

    httpTesting
      .expectOne(`/api/vendeur/clients/${autreId}/`)
      .flush({
        ...client,
        id: autreId,
        nom: 'Mamadou Sow',
      });

    await fixture.whenStable();

    expect(element().textContent).toContain('Mamadou Sow');
    expect(element().textContent).not.toContain('Awa Diop');
  });

  it('bloque un identifiant invalide sans appel API', async () => {
    httpTesting.expectOne(url).flush(client);

    parametres.next(
      convertToParamMap({ id: 'invalide' }),
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’identifiant du client est invalide.',
    );
    expect(composant.identifiantValide()).toBe(false);

    composant.actualiser();

    httpTesting.expectNone(
      (demande) =>
        demande.url.startsWith('/api/vendeur/clients/'),
    );
  });
});

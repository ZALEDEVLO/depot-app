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
import { DetailProduitVendeur } from './detail-produit-vendeur';

describe('DetailProduitVendeur', () => {
  let fixture: ComponentFixture<DetailProduitVendeur>;
  let composant: DetailProduitVendeur;
  let httpTesting: HttpTestingController;

  let parametres:
    BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';

  const base = '/api/vendeur/catalogue/produits/';
  const url = `${base}${id}/`;

  const produit = {
    id,
    categorie_id: '33333333-3333-4333-8333-333333333333',
    categorie_nom: 'Alimentation',
    reference: 'RIZ-001',
    nom: 'Riz test',
    description: 'Produit de test.',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '0.500',
    seuil_alerte_stock: '2.000',
    publie: true,
    archive: false,
    images: [],
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T17:00:00Z',
  };

  beforeEach(async () => {
    parametres = new BehaviorSubject(
      convertToParamMap({ id }),
    );

    await TestBed.configureTestingModule({
      imports: [DetailProduitVendeur],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    vi.spyOn(
      TestBed.inject(ActivatedRoute),
      'paramMap',
      'get',
    ).mockReturnValue(parametres.asObservable());

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailProduitVendeur);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche le chargement puis toutes les valeurs du produit', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement de la fiche produit',
    );

    httpTesting.expectOne(url).flush(produit);

    await fixture.whenStable();

    const texte = element().textContent;

    for (const valeur of [
      'Riz test',
      'RIZ-001',
      'Alimentation',
      '15000.00',
      '10.000',
      '0,5, puis 1, 2, 3',
      'Quantité proposée par défaut',
      '2.000',
      'Publié',
      'Non archivé',
      '13/11/2026 16:00',
      '13/11/2026 17:00',
    ]) {
      expect(texte).toContain(valeur);
    }

    expect(texte).toContain(
      'Aucune image enregistrée.',
    );

    expect(
      element().querySelector(
        `a[href="/vendeur/produits/${id}/modifier"]`,
      ),
    ).not.toBeNull();
  });

  it('affiche un produit archivé et son image principale', async () => {
    httpTesting.expectOne(url).flush({
      ...produit,
      publie: false,
      archive: true,
      images: [
        {
          id: 'image-test',
          image: '/media/produits/test.jpg',
          texte_alternatif: 'Sac de riz',
          ordre_affichage: 0,
          est_principale: true,
        },
      ],
    });

    await fixture.whenStable();

    expect(element().textContent).toContain('Archivé');
    expect(element().textContent).toContain('Non publié');
    expect(element().textContent).toContain(
      'Image principale',
    );

    expect(
      element().querySelector('img')?.getAttribute('alt'),
    ).toBe('Sac de riz');

    expect(
      element().querySelector('form'),
    ).toBeNull();

    expect(
      element().querySelector(
        `a[href="/vendeur/produits/${id}/modifier"]`,
      ),
    ).toBeNull();

    expect(element().textContent).toContain(
      'Ce produit est archivé et ne peut pas être modifié.',
    );
  });

  it('affiche une ressource introuvable puis permet de réessayer', async () => {
    httpTesting.expectOne(url).flush(
      {},
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'introuvable ou inaccessible',
    );

    composant.actualiser();

    httpTesting.expectOne(url).flush(produit);

    await fixture.whenStable();

    expect(composant.erreur()).toBe('');
    expect(composant.produit()?.nom).toBe('Riz test');
  });

  it('affiche un accès refusé', async () => {
    httpTesting.expectOne(url).flush(
      {},
      {
        status: 403,
        statusText: 'Forbidden',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Accès refusé.',
    );

    expect(composant.produit()).toBeNull();
  });

  it('annule la lecture précédente au changement de route', async () => {
    const ancienneLecture = httpTesting.expectOne(url);

    parametres.next(
      convertToParamMap({ id: autreId }),
    );

    expect(ancienneLecture.cancelled).toBe(true);

    httpTesting.expectOne(`${base}${autreId}/`).flush({
      ...produit,
      id: autreId,
      nom: 'Autre produit',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Autre produit',
    );

    expect(element().textContent).not.toContain(
      'Riz test',
    );
  });

  it('bloque un identifiant invalide', async () => {
    httpTesting.expectOne(url).flush(produit);

    parametres.next(
      convertToParamMap({ id: 'invalide' }),
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’identifiant du produit est invalide.',
    );

    composant.actualiser();

    httpTesting.expectNone(
      (demande) => demande.url.startsWith(base),
    );
  });
});

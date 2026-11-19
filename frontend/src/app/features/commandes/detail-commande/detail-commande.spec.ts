import { CatalogueService } from '../../../core/catalogue/catalogue.service';
import { of } from 'rxjs';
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
import { Commande } from '../../../core/commandes/commandes.models';

import { DetailCommande } from './detail-commande';

describe('DetailCommande', () => {
  let fixture: ComponentFixture<DetailCommande>;
  let composant: DetailCommande;
  let httpTesting: HttpTestingController;

  const id =
    '11111111-1111-4111-8111-111111111111';

  const autreId =
    '22222222-2222-4222-8222-222222222222';

  const urlDetail = `/api/commandes/${id}/`;
  const urlAnnulation = `${urlDetail}annuler/`;

  let parametres:
    BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const commande: Commande = {
    id,
    numero_commande: 'CMD-TEST-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Zale',
    telephone_contact: '771250585',
    adresse_livraison: '',
    commentaire_client: 'Retrait demain.',
    motif_refus_annulation: '',
    sous_total: '30000.00',
    frais_livraison: '0.00',
    total: '30000.00',
    date_commande: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
    articles: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        produit_id: '44444444-4444-4444-8444-444444444444',
        reference_produit: 'RIZ-001',
        nom_produit: 'Sac de riz historique',
        unite_vente: 'sac',
        quantite: '2.000',
        prix_unitaire: '15000.00',
        total_ligne: '30000.00',
      },
    ],
  };

  beforeEach(async () => {
    parametres = new BehaviorSubject(
      convertToParamMap({ id }),
    );

    await TestBed.configureTestingModule({
      imports: [DetailCommande],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CatalogueService, useValue: {
          obtenirProduit: (id: string) => of({
            id, reference:'LECTURE-ILLUSTRATION', nom:'Illustration du produit', description:'',
            prix:'0.00', stock:'0.000', unite_vente:'piece', quantite_minimale:'0.500', pas_quantite:'0.500',
            categorie:{id:'categorie',nom:'Categorie',description:'',image:null,ordre_affichage:0}, images:[],
          }),
        } },
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    const route = TestBed.inject(ActivatedRoute);

    vi.spyOn(
      route,
      'paramMap',
      'get',
    ).mockReturnValue(
      parametres.asObservable(),
    );

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(DetailCommande);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function charger(
    contenu: Commande = commande,
  ): Promise<void> {
    httpTesting.expectOne(urlDetail).flush(contenu);
    await fixture.whenStable();
  }

  function preparerAnnulation(): void {
    composant.formulaire.controls.motif.setValue(
      '  Changement de programme.  ',
    );
    composant.preparerAnnulation();
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement de la commande',
    );

    await charger();

    expect(composant.chargement()).toBe(false);
  });

  it('affiche le détail et les valeurs historiques des articles', async () => {
    await charger();

    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
    expect(element().textContent).toContain(
      'Sac de riz historique',
    );
    expect(element().textContent).toContain('15000.00');
    expect(element().textContent).toContain('30000.00');
    expect(composant.commande()?.date_commande).toBe('2026-11-13T16:00:00Z');
    expect(element().textContent).not.toContain('13/11/2026 16:00');
    expect(composant.commande()?.commentaire_client).toBe('Retrait demain.');
    expect(element().textContent).not.toContain('Retrait demain.');
    expect(composant.peutAnnuler()).toBe(true);
  });

  it('ne propose pas l’annulation d’une commande confirmée', async () => {
    await charger({
      ...commande,
      statut: 'CONFIRMEE',
    });

    expect(composant.peutAnnuler()).toBe(false);
    expect(element().textContent).not.toContain(
      'Demander l’annulation',
    );

    preparerAnnulation();
    composant.confirmerAnnulation();

    httpTesting.expectNone(urlAnnulation);
  });

  it('permet de conserver la commande sans envoyer de requête', async () => {
    await charger();

    preparerAnnulation();

    expect(composant.confirmation()).toBe(true);

    composant.revenir();
    composant.confirmerAnnulation();

    expect(composant.confirmation()).toBe(false);

    httpTesting.expectNone(urlAnnulation);
  });

  it('annule après confirmation avec un motif normalisé', async () => {
    await charger();

    preparerAnnulation();
    composant.confirmerAnnulation();

    const requete = httpTesting.expectOne(urlAnnulation);

    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({
      motif: 'Changement de programme.',
    });

    requete.flush({
      ...commande,
      statut: 'ANNULEE',
      motif_refus_annulation: 'Changement de programme.',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'La commande a été annulée.',
    );
    expect(element().textContent).toContain('Annulée');
    expect(element().textContent).toContain(
      'Changement de programme.',
    );
    expect(composant.peutAnnuler()).toBe(false);

    httpTesting.expectNone(urlDetail);
  });

  it('refuse un motif de plus de 2000 caractères', async () => {
    await charger();

    composant.formulaire.controls.motif.setValue(
      'a'.repeat(2001),
    );
    composant.preparerAnnulation();

    await fixture.whenStable();

    expect(composant.confirmation()).toBe(false);
    expect(element().textContent).toContain(
      'Le motif est limité à 2000 caractères.',
    );

    httpTesting.expectNone(urlAnnulation);
  });

  it('empêche les doubles demandes et une lecture concurrente', async () => {
    await charger();

    preparerAnnulation();
    composant.confirmerAnnulation();
    composant.confirmerAnnulation();
    composant.actualiser();

    const requete = httpTesting.expectOne(urlAnnulation);

    expect(composant.envoi()).toBe(true);

    httpTesting.expectNone(urlDetail);

    requete.flush({
      ...commande,
      statut: 'ANNULEE',
    });

    await fixture.whenStable();

    expect(composant.envoi()).toBe(false);
  });

  it('affiche un refus métier puis exige une actualisation', async () => {
    await charger();

    preparerAnnulation();
    composant.confirmerAnnulation();

    httpTesting.expectOne(urlAnnulation).flush(
      {
        statut: ['Cette commande ne peut plus être annulée.'],
      },
      {
        status: 400,
        statusText: 'Bad Request',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Cette commande ne peut plus être annulée.',
    );
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.peutAnnuler()).toBe(false);

    composant.actualiser();

    await charger({
      ...commande,
      statut: 'CONFIRMEE',
    });

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.peutAnnuler()).toBe(false);
  });

  it('ne répète pas l’annulation après une erreur réseau', async () => {
    await charger();

    preparerAnnulation();
    composant.confirmerAnnulation();

    httpTesting
      .expectOne(urlAnnulation)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.peutAnnuler()).toBe(false);

    preparerAnnulation();
    composant.confirmerAnnulation();

    httpTesting.expectNone(urlAnnulation);
  });

  it('affiche une commande introuvable', async () => {
    httpTesting.expectOne(urlDetail).flush(
      {},
      {
        status: 404,
        statusText: 'Not Found',
      },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Commande introuvable ou non accessible',
    );
    expect(composant.commande()).toBeNull();
  });

  it('affiche un refus d’accès', async () => {
    httpTesting.expectOne(urlDetail).flush(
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
    expect(composant.commande()).toBeNull();
  });

  it('permet de relancer un chargement échoué', async () => {
    httpTesting.expectOne(urlDetail).flush(
      {},
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    await fixture.whenStable();

    composant.actualiser();

    await charger();

    expect(composant.erreur()).toBe('');
    expect(element().textContent).toContain(
      'CMD-TEST-001',
    );
  });

  it('annule la lecture précédente lorsque l’identifiant change', async () => {
    const ancienne = httpTesting.expectOne(urlDetail);

    parametres.next(
      convertToParamMap({ id: autreId }),
    );

    expect(ancienne.cancelled).toBe(true);

    httpTesting
      .expectOne(`/api/commandes/${autreId}/`)
      .flush({
        ...commande,
        id: autreId,
        numero_commande: 'CMD-TEST-002',
      });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'CMD-TEST-002',
    );
    expect(element().textContent).not.toContain(
      'CMD-TEST-001',
    );
  });

  it('refuse un identifiant mal formé sans requête API supplémentaire', async () => {
    await charger();

    parametres.next(
      convertToParamMap({ id: 'identifiant-invalide' }),
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’identifiant de commande est invalide.',
    );
    expect(composant.commande()).toBeNull();

    httpTesting.expectNone(
      (demande) =>
        demande.url.startsWith('/api/commandes/'),
    );
  });
});

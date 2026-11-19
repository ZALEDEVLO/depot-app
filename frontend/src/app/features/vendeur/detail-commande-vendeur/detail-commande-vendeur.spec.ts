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
import {
  CommandeVendeur,
} from '../../../core/commandes-vendeur/commandes-vendeur.models';

import {
  DetailCommandeVendeur,
} from './detail-commande-vendeur';

describe('DetailCommandeVendeur', () => {
  let fixture: ComponentFixture<DetailCommandeVendeur>;
  let composant: DetailCommandeVendeur;
  let httpTesting: HttpTestingController;

  let parametres:
    BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';

  const url = `/api/vendeur/commandes/${id}/`;

  const commande: CommandeVendeur = {
    id,
    numero_commande: 'CMD-VENDEUR-001',
    statut: 'EN_ATTENTE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Destinataire Test',
    telephone_contact: '770000003',
    adresse_livraison: '',
    commentaire_client: 'Retrait demain.',
    motif_refus_annulation: '',
    sous_total: '30000.00',
    frais_livraison: '0.00',
    total: '30000.00',
    date_commande: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
    client: {
      id: '33333333-3333-4333-8333-333333333333',
      nom: 'Client Test',
      email: 'client@example.com',
      telephone: '770000002',
    },
    articles: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        produit_id: '55555555-5555-4555-8555-555555555555',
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
      imports: [DetailCommandeVendeur],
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

    const route = TestBed.inject(ActivatedRoute);

    vi.spyOn(route, 'paramMap', 'get').mockReturnValue(
      parametres.asObservable(),
    );

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(DetailCommandeVendeur);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function charger(
    contenu: CommandeVendeur = commande,
  ): Promise<void> {
    httpTesting.expectOne(url).flush(contenu);
    await fixture.whenStable();
  }

  function bouton(texte: string): HTMLButtonElement {
    const resultat = Array.from(
      element().querySelectorAll<HTMLButtonElement>('button'),
    ).find(
      (candidat) => candidat.textContent?.trim() === texte,
    );

    expect(resultat).toBeDefined();

    return resultat!;
  }

  it('affiche le chargement initial', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement de la commande',
    );

    await charger();

    expect(composant.chargement()).toBe(false);
  });

  it('affiche les trois sections demandées et conserve les données non affichées dans le modèle', async () => {
    await charger();
    const texte = element().textContent;
    for (const valeur of ['Articles commandés', 'Montants enregistrés', 'Traiter la commande',
      'CMD-VENDEUR-001', 'Sac de riz historique', '15000.00', '30000.00']) {
      expect(texte).toContain(valeur);
    }
    expect(texte).not.toContain('Client Test');
    expect(texte).not.toContain('Destinataire Test');
    expect(texte).not.toContain('Retrait demain.');
    expect(composant.commande()?.client.nom).toBe('Client Test');
    expect(composant.commande()?.nom_destinataire).toBe('Destinataire Test');
    expect(composant.commande()?.commentaire_client).toBe('Retrait demain.');
    expect(element().querySelector('[aria-labelledby="numero-vendeur"]')).toBeNull();
  });

  it('demande confirmation avant tout envoi', async () => {
    await charger();

    bouton('Confirmer cette commande').click();

    await fixture.whenStable();

    expect(composant.confirmation()?.action).toBe('confirmer');

    httpTesting.expectNone(`${url}confirmer/`);
    httpTesting.expectNone(`${url}refuser/`);
  });

  it('confirme après validation depuis les boutons de l’écran', async () => {
    await charger();

    bouton('Confirmer cette commande').click();
    await fixture.whenStable();

    bouton('Oui, confirmer la commande').click();

    const requete = httpTesting.expectOne(
      `${url}confirmer/`,
    );

    expect(requete.request.body).toEqual({});

    requete.flush({
      ...commande,
      statut: 'CONFIRMEE',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'La commande a été confirmée.',
    );
    expect(composant.commande()?.statut).toBe('CONFIRMEE');
    expect(composant.peutTraiter()).toBe(false);
  });

  it('refuse un motif vide ou composé d’espaces', async () => {
    await charger();

    composant.motif.setValue('   ');
    composant.preparer('refuser');

    await fixture.whenStable();

    expect(composant.confirmation()).toBeNull();
    expect(element().textContent).toContain(
      'Un motif est obligatoire pour refuser.',
    );

    httpTesting.expectNone(`${url}refuser/`);
  });

  it('refuse un motif trop long', async () => {
    await charger();

    composant.motif.setValue('a'.repeat(2001));
    composant.preparer('refuser');

    await fixture.whenStable();

    expect(composant.confirmation()).toBeNull();
    expect(element().textContent).toContain(
      'Le motif est limité à 2000 caractères.',
    );

    httpTesting.expectNone(`${url}refuser/`);
  });

  it('envoie le motif normalisé et figé lors de la confirmation', async () => {
    await charger();

    composant.motif.setValue('  Produit indisponible.  ');
    composant.preparer('refuser');

    composant.motif.setValue('Autre texte non confirmé.');
    composant.executerAction();

    const requete = httpTesting.expectOne(`${url}refuser/`);

    expect(requete.request.body).toEqual({
      motif: 'Produit indisponible.',
    });

    requete.flush({
      ...commande,
      statut: 'REFUSEE',
      motif_refus_annulation: 'Produit indisponible.',
    });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'La commande a été refusée.',
    );
    expect(element().textContent).toContain(
      'Produit indisponible.',
    );
    expect(composant.peutTraiter()).toBe(false);
  });

  it('permet de revenir sans envoyer', async () => {
    await charger();

    composant.preparer('confirmer');
    composant.revenir();
    composant.executerAction();

    expect(composant.confirmation()).toBeNull();

    httpTesting.expectNone(`${url}confirmer/`);
  });

  it('empêche les doubles envois et l’actualisation pendant une action', async () => {
    await charger();

    composant.preparer('confirmer');
    composant.executerAction();
    composant.executerAction();
    composant.actualiser();

    const requete = httpTesting.expectOne(`${url}confirmer/`);

    httpTesting.expectNone(url);

    requete.flush({
      ...commande,
      statut: 'CONFIRMEE',
    });

    await fixture.whenStable();

    expect(composant.envoi()).toBe(false);
  });

  it('ne traite pas une commande déjà confirmée', async () => {
    await charger({
      ...commande,
      statut: 'CONFIRMEE',
    });

    composant.preparer('confirmer');
    composant.executerAction();

    expect(composant.peutTraiter()).toBe(false);

    httpTesting.expectNone(`${url}confirmer/`);
    httpTesting.expectNone(`${url}refuser/`);
  });

  it('affiche une erreur métier et exige une actualisation', async () => {
    await charger();

    composant.preparer('confirmer');
    composant.executerAction();

    httpTesting.expectOne(`${url}confirmer/`).flush(
      { stock: ['Stock insuffisant.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Stock insuffisant.',
    );
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.peutTraiter()).toBe(false);

    composant.actualiser();
    await charger();

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.peutTraiter()).toBe(true);
  });

  it('ne relance pas une action après une erreur réseau', async () => {
    await charger();

    composant.preparer('confirmer');
    composant.executerAction();

    httpTesting
      .expectOne(`${url}confirmer/`)
      .error(new ProgressEvent('error'));

    await fixture.whenStable();

    composant.preparer('confirmer');
    composant.executerAction();

    expect(composant.verificationNecessaire()).toBe(true);

    httpTesting.expectNone(`${url}confirmer/`);
  });

  it('affiche une commande introuvable', async () => {
    httpTesting.expectOne(url).flush(
      {},
      { status: 404, statusText: 'Not Found' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Commande introuvable ou inaccessible',
    );
    expect(composant.commande()).toBeNull();
  });

  it('recharge le détail quand l’identifiant change', async () => {
    const ancienneLecture = httpTesting.expectOne(url);

    parametres.next(
      convertToParamMap({ id: autreId }),
    );

    expect(ancienneLecture.cancelled).toBe(true);

    httpTesting
      .expectOne(`/api/vendeur/commandes/${autreId}/`)
      .flush({
        ...commande,
        id: autreId,
        numero_commande: 'CMD-VENDEUR-002',
      });

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'CMD-VENDEUR-002',
    );
    expect(element().textContent).not.toContain(
      'CMD-VENDEUR-001',
    );
  });

  it('affiche un refus d’accès', async () => {
    httpTesting.expectOne(url).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain('Accès refusé.');
    expect(composant.commande()).toBeNull();
  });

  it('bloque un identifiant mal formé', async () => {
    await charger();

    parametres.next(
      convertToParamMap({ id: 'invalide' }),
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’identifiant de commande est invalide.',
    );

    httpTesting.expectNone(
      (requete) =>
        requete.url.startsWith('/api/vendeur/commandes/'),
    );
  });
});

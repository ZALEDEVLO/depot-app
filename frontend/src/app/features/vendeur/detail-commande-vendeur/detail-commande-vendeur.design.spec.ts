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

describe('Design simplifié du détail vendeur', () => {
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

  it('limite les sections métier aux articles, montants et traitement', async () => {
    await charger();
    const sections = element().querySelectorAll('.contenu-commande > section');
    expect(sections).toHaveLength(3);
    expect(Array.from(sections).map((s) => s.querySelector('h3')?.textContent?.trim())).toEqual([
      'Articles commandés', 'Montants enregistrés', 'Traiter la commande',
    ]);
    expect(element().querySelector('#titre-detail-vendeur')).toBeNull();
    expect(element().querySelector('[aria-labelledby="numero-vendeur"]')).toBeNull();
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('ne réaffiche pas le bloc client, les dates, l’adresse ou le commentaire', async () => {
    await charger({ ...commande, mode_reception: 'LIVRAISON', adresse_livraison: 'Adresse masquée de test', commentaire_client: 'Commentaire masqué de test' });
    for (const valeur of ['Client Test', 'Destinataire Test', 'client@example.com', 'Date de commande', 'Dernière modification', 'Adresse masquée de test', 'Commentaire masqué de test']) {
      expect(element().textContent).not.toContain(valeur);
    }
    expect(composant.commande()?.adresse_livraison).toBe('Adresse masquée de test');
    expect(element().querySelector('.contexte-traitement')?.textContent).toContain('Livraison');
  });

  it('conserve les articles historiques et les montants enregistrés sans recalcul', async () => {
    await charger();
    const articles = element().querySelector('.articles')!;
    for (const texte of ['Sac de riz historique', 'RIZ-001', '2.000 sac', '15000.00', '30000.00']) {
      expect(articles.textContent).toContain(texte);
    }
    const montants = element().querySelector('.montants')!;
    expect(montants.querySelectorAll('dl > div')).toHaveLength(3);
    expect(montants.querySelector('.total')?.textContent).toBe('30000.00');
    expect(montants.textContent).toContain('0.00');
  });

  it('garde le numéro et le statut dans la section de traitement et les outils de navigation', async () => {
    await charger();
    const contexte = element().querySelector('.traitement .contexte-traitement')!;
    expect(contexte.textContent).toContain('CMD-VENDEUR-001');
    expect(contexte.textContent).toContain('En attente');
    expect(contexte.textContent).toContain('Retrait au dépôt');
    expect(element().querySelector('a[href="/vendeur/commandes"]')).not.toBeNull();
    expect(element().querySelector('a[href="/connexion"]')).not.toBeNull();
    expect(bouton('Actualiser le détail').disabled).toBe(false);
  });

  it('ne confirme qu’après validation explicite et permet de revenir sans envoyer', async () => {
    await charger();
    bouton('Confirmer cette commande').click();
    await fixture.whenStable();
    expect(element().querySelector('.confirmation')?.textContent).toContain(commande.numero_commande);
    httpTesting.expectNone(`${url}confirmer/`);
    bouton('Revenir sans envoyer').click();
    await fixture.whenStable();
    expect(element().querySelector('.confirmation')).toBeNull();
    httpTesting.expectNone((r) => r.method !== 'GET');
  });

  it('garde le motif enregistré dans Traiter la commande après clôture', async () => {
    await charger({ ...commande, statut: 'REFUSEE', motif_refus_annulation: 'Rupture confirmée.' });
    const traitement = element().querySelector('.traitement')!;
    expect(traitement.querySelector('.motif-enregistre')?.textContent).toContain('Rupture confirmée.');
    expect(traitement.textContent).toContain('commande clôturée');
    expect(traitement.querySelector('button')).toBeNull();
    expect(element().querySelectorAll('.contenu-commande > section')).toHaveLength(3);
  });

  it('bloque les actions après un résultat incertain tout en conservant les trois sections', async () => {
    await charger();
    composant.preparer('confirmer');
    composant.executerAction();
    httpTesting.expectOne(`${url}confirmer/`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(composant.verificationNecessaire()).toBe(true);
    expect(element().querySelector('.traitement button')).toBeNull();
    expect(element().querySelector('.avertissement')?.textContent).toContain('dernier état connu');
    expect(element().querySelectorAll('.contenu-commande > section')).toHaveLength(3);
    composant.executerAction();
    httpTesting.expectNone(`${url}confirmer/`);
  });

  it('gère une liste d’articles vide sans ajouter d’article fictif', async () => {
    await charger({ ...commande, articles: [] });
    expect(element().querySelector('.articles')?.textContent).toContain('Aucun article renvoyé par le serveur.');
    expect(element().querySelector('.ligne-article')).toBeNull();
    expect(element().querySelector('.montants .total')?.textContent).toBe('30000.00');
    expect(element().querySelectorAll('.contenu-commande > section')).toHaveLength(3);
  });
});

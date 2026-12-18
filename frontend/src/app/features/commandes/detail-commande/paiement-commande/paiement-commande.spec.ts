import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Commande } from '../../../../core/commandes/commandes.models';
import { PaiementCommande } from './paiement-commande';

const ID = '11111111-1111-4111-8111-111111111111';

function commande(surcharge: Partial<Commande> = {}): Commande {
  const base: Commande = {
    id: ID,
    numero_commande: 'CMD-001',
    statut: 'CONFIRMEE',
    mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Awa',
    telephone_contact: '771111111',
    adresse_livraison: '',
    commentaire_client: '',
    motif_refus_annulation: '',
    sous_total: '15000.00',
    frais_livraison: '0.00',
    total: '15000.00',
    date_commande: '2026-12-17T10:00:00Z',
    modifie_le: '2026-12-17T10:00:00Z',
    articles: [],
  };

  return { ...base, ...surcharge } as Commande;
}

describe('PaiementCommande', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaiementCommande],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function afficher(contenu: Commande) {
    const fixture = TestBed.createComponent(PaiementCommande);
    fixture.componentRef.setInput('commande', contenu);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function texte(fixture: { nativeElement: unknown }): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  it('propose le paiement sans requête pour une commande confirmée', async () => {
    const fixture = await afficher(commande());

    expect(texte(fixture)).toMatch(/Payer\s+15\s*000\s+FCFA/);
  });

  it('ne montre rien pour une commande en attente', async () => {
    const fixture = await afficher(commande({ statut: 'EN_ATTENTE' }));

    expect(texte(fixture)).toBe('');
  });

  it('affiche Payée en ligne quand le serveur indique PAYE', async () => {
    const fixture = await afficher(
      commande({
        paiement: {
          statut: 'PAYE',
          montant: 15000,
          paye_le: '2026-12-17T10:30:00Z',
        },
      }),
    );

    expect(texte(fixture)).toContain('Payée en ligne');
    expect(texte(fixture)).not.toContain('Payer 15');
  });

  it('démarre le paiement par un POST puis propose la vérification', async () => {
    const ouvertureOrigine = window.open;
    window.open = (() => null) as typeof window.open;

    try {
      const fixture = await afficher(commande());
      const bouton = (fixture.nativeElement as HTMLElement)
        .querySelector('button.principal') as HTMLButtonElement;

      bouton.click();

      const requete = http.expectOne((r) =>
        r.url.endsWith(`/paiements/commandes/${ID}/payer/`),
      );

      expect(requete.request.method).toBe('POST');

      requete.flush({
        id: 'p1',
        statut: 'EN_ATTENTE',
        montant: 15000,
        devise: 'XOF',
        url_paiement: 'https://app.paydunya.com/sandbox-checkout/invoice/test_abc',
        cree_le: '2026-12-17T10:00:00Z',
        paye_le: null,
      });

      await fixture.whenStable();
      fixture.detectChanges();

      expect(texte(fixture)).toContain('Vérifier mon paiement');
    } finally {
      window.open = ouvertureOrigine;
    }
  });

  it('annonce le paiement au retrait quand le paiement en ligne est coupé', async () => {
    const fixture = await afficher(commande({ paiement_en_ligne: false }));

    expect(texte(fixture)).toContain('pas encore disponible');
    expect(texte(fixture)).not.toContain('Payer 15');
  });

  it('propose le paiement quand le serveur l’active explicitement', async () => {
    const fixture = await afficher(commande({ paiement_en_ligne: true }));

    expect(texte(fixture)).toMatch(/Payer\s+15\s*000\s+FCFA/);
  });
});

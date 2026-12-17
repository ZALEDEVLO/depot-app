import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CommandeVendeur } from '../../../../core/commandes-vendeur/commandes-vendeur.models';
import { PaiementVendeur } from './paiement-vendeur';

const ID = '11111111-1111-4111-8111-111111111111';

function commande(surcharge: Partial<CommandeVendeur> = {}): CommandeVendeur {
  const base: CommandeVendeur = {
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
    client: { id: 'c1', nom: 'Awa', email: 'awa@example.com', telephone: '771111111' },
  };

  return { ...base, ...surcharge } as CommandeVendeur;
}

describe('PaiementVendeur', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaiementVendeur],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function afficher(contenu: CommandeVendeur) {
    const fixture = TestBed.createComponent(PaiementVendeur);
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

  function bouton(fixture: { nativeElement: unknown }, libelle: string) {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => (b.textContent ?? '').includes(libelle));
  }

  it('ne montre rien pour une commande en attente sans paiement', async () => {
    const fixture = await afficher(commande({ statut: 'EN_ATTENTE' }));

    expect(texte(fixture)).toBe('');
  });

  it('propose l’encaissement pour une commande confirmée non payée', async () => {
    const fixture = await afficher(commande());

    expect(texte(fixture)).toContain('Non payée');
    expect(bouton(fixture, 'Encaissé à la réception')).toBeTruthy();
  });

  it('distingue le paiement en ligne et le paiement en espèces', async () => {
    const enLigne = await afficher(
      commande({
        paiement: { statut: 'PAYE', montant: 15000, paye_le: '2026-12-17T10:30:00Z', origine: 'PAYDUNYA' },
      }),
    );

    expect(texte(enLigne)).toContain('Payée en ligne');
    expect(bouton(enLigne, 'Encaissé à la réception')).toBeUndefined();

    const especes = await afficher(
      commande({
        paiement: { statut: 'PAYE', montant: 15000, paye_le: '2026-12-17T10:30:00Z', origine: 'ESPECES' },
      }),
    );

    expect(texte(especes)).toContain('Payée en espèces');
  });

  it('demande une confirmation puis enregistre l’encaissement', async () => {
    const fixture = await afficher(commande());
    let recu: CommandeVendeur | null = null;

    fixture.componentInstance.miseAJour.subscribe((valeur) => {
      recu = valeur;
    });

    bouton(fixture, 'Encaissé à la réception')?.click();
    fixture.detectChanges();

    expect(texte(fixture)).toContain('Confirmez-vous avoir encaissé');

    bouton(fixture, 'Oui, enregistrer')?.click();

    const requete = http.expectOne((r) =>
      r.url.endsWith(`/paiements/vendeur/commandes/${ID}/encaisser/`),
    );

    expect(requete.request.method).toBe('POST');

    requete.flush(
      commande({
        paiement: { statut: 'PAYE', montant: 15000, paye_le: '2026-12-17T10:30:00Z', origine: 'ESPECES' },
      }),
    );

    await fixture.whenStable();

    expect(recu).not.toBeNull();
  });

  it('n’envoie rien quand on revient sans enregistrer', async () => {
    const fixture = await afficher(commande());

    bouton(fixture, 'Encaissé à la réception')?.click();
    fixture.detectChanges();
    bouton(fixture, 'Revenir sans enregistrer')?.click();
    fixture.detectChanges();

    expect(bouton(fixture, 'Encaissé à la réception')).toBeTruthy();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import { CommandeVendeur } from '../../../core/commandes-vendeur/commandes-vendeur.models';
import { DetailCommandeVendeur } from './detail-commande-vendeur';

describe('Parcours complet DetailCommandeVendeur', () => {
  let fixture: ComponentFixture<DetailCommandeVendeur>;
  let composant: DetailCommandeVendeur;
  let http: HttpTestingController;
  let parametres: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';
  const url = `/api/vendeur/commandes/${id}/`;
  const commande: CommandeVendeur = {
    id, numero_commande: 'CMD-PARCOURS-001', statut: 'EN_ATTENTE', mode_reception: 'RETRAIT_DEPOT',
    nom_destinataire: 'Destinataire', telephone_contact: '770000003', adresse_livraison: '',
    commentaire_client: '', motif_refus_annulation: '', sous_total: '30000.00', frais_livraison: '0.00',
    total: '30000.00', date_commande: '2026-11-13T16:00:00Z', modifie_le: '2026-11-13T16:00:00Z',
    client: { id: 'client-test', nom: 'Client Test', email: 'client@example.com', telephone: '770000002' },
    articles: [{ id: 'article-test', produit_id: 'produit-test', reference_produit: 'RIZ-001',
      nom_produit: 'Riz historique', unite_vente: 'sac', quantite: '2.000',
      prix_unitaire: '15000.00', total_ligne: '30000.00' }],
  };
  beforeEach(async () => {
    parametres = new BehaviorSubject(convertToParamMap({ id }));
    await TestBed.configureTestingModule({ imports: [DetailCommandeVendeur], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] }).compileComponents();
    vi.spyOn(TestBed.inject(ActivatedRoute), 'paramMap', 'get').mockReturnValue(parametres.asObservable());
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetailCommandeVendeur);
    composant = fixture.componentInstance;
  });
  afterEach(() => http.verify());
  async function charger(modifications: Partial<CommandeVendeur> = {}): Promise<void> {
    http.expectOne(url).flush({ ...commande, ...modifications });
    await fixture.whenStable();
  }
  function bouton(texte: string): HTMLButtonElement {
    const boutons = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>);
    const resultat = boutons.find((item) => item.textContent?.trim() === texte);
    expect(resultat).toBeDefined();
    return resultat!;
  }

  it('propose confirmation, refus et annulation en attente', async () => {
    await charger();
    expect(composant.actionsDisponibles()).toEqual(['confirmer', 'refuser', 'annuler']);
  });
  it('propose préparation et annulation sur un retrait confirmé', async () => {
    await charger({ statut: 'CONFIRMEE' });
    expect(composant.actionsDisponibles()).toEqual(['preparer', 'annuler']);
    expect(composant.peutTraiter()).toBe(false);
    expect(composant.peutAgir()).toBe(true);
  });
  it('refuse un motif vide pour l’annulation', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.motif.setValue('   ');
    composant.preparer('annuler');
    await fixture.whenStable();
    expect(composant.confirmation()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Un motif est obligatoire pour annuler.');
    http.expectNone(`${url}annuler/`);
  });
  it('refuse un motif d’annulation trop long', async () => {
    await charger();
    composant.motif.setValue('x'.repeat(2001));
    composant.preparer('annuler');
    expect(composant.confirmation()).toBeNull();
    http.expectNone(`${url}annuler/`);
  });
  it('fige le motif confirmé et annule sans modifier le stock dans le navigateur', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.motif.setValue('  Demande du client.  ');
    composant.preparer('annuler');
    composant.motif.setValue('Texte non confirmé');
    composant.executerAction();
    const requete = http.expectOne(`${url}annuler/`);
    expect(requete.request.body).toEqual({ motif: 'Demande du client.' });
    requete.flush({ ...commande, statut: 'ANNULEE', motif_refus_annulation: 'Demande du client.' });
    await fixture.whenStable();
    expect(composant.commande()?.statut).toBe('ANNULEE');
    expect(composant.actionsDisponibles()).toEqual([]);
    expect(composant.information()).toContain('annulée');
    http.expectNone((requete) => requete.url.includes('/catalogue/'));
  });
  it('explique la restitution du stock avant annulation confirmée', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('restituera au stock');
    http.expectNone(`${url}annuler/`);
  });
  it('n’annonce pas de restitution pour une commande en attente', async () => {
    await charger();
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('n’ajoute aucune quantité au stock');
  });
  it('permet de revenir sans annuler la commande', async () => {
    await charger();
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    composant.revenir();
    composant.executerAction();
    http.expectNone(`${url}annuler/`);
  });
  it('effectue préparation, prête et retrait terminé depuis les boutons', async () => {
    await charger({ statut: 'CONFIRMEE' });
    bouton('Commencer la préparation').click();
    await fixture.whenStable();
    http.expectNone(`${url}preparer/`);
    bouton('Oui, commencer la préparation').click();
    http.expectOne(`${url}preparer/`).flush({ ...commande, statut: 'EN_PREPARATION' });
    await fixture.whenStable();
    expect(composant.actionsDisponibles()).toEqual(['prete']);
    bouton('Marquer comme prête').click();
    await fixture.whenStable();
    bouton('Oui, marquer la commande prête').click();
    http.expectOne(`${url}prete/`).flush({ ...commande, statut: 'PRETE' });
    await fixture.whenStable();
    expect(composant.actionsDisponibles()).toEqual(['terminer']);
    bouton('Terminer le retrait').click();
    await fixture.whenStable();
    bouton('Oui, terminer le retrait').click();
    http.expectOne(`${url}terminer/`).flush({ ...commande, statut: 'TERMINEE' });
    await fixture.whenStable();
    expect(composant.commande()?.statut).toBe('TERMINEE');
    expect(composant.actionsDisponibles()).toEqual([]);
    http.expectNone((requete) => requete.url.includes('/catalogue/'));
  });
  it('ne permet plus l’annulation en préparation', async () => {
    await charger({ statut: 'EN_PREPARATION' });
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    composant.executerAction();
    expect(composant.actionsDisponibles()).toEqual(['prete']);
    http.expectNone(`${url}annuler/`);
  });
  it('ne propose pas les étapes de retrait sur une livraison', async () => {
    await charger({ statut: 'CONFIRMEE', mode_reception: 'LIVRAISON', adresse_livraison: 'Adresse test' });
    expect(composant.actionsDisponibles()).toEqual(['annuler']);
    composant.preparer('preparer');
    composant.executerAction();
    http.expectNone(`${url}preparer/`);
  });
  it('ne propose aucune action pour les statuts clôturés ou expédiés', async () => {
    await charger({ statut: 'TERMINEE' });
    for (const statut of ['TERMINEE', 'REFUSEE', 'ANNULEE', 'EXPEDIEE'] as const) {
      composant.commande.set({ ...commande, statut });
      expect(composant.actionsDisponibles()).toEqual([]);
    }
  });
  it('empêche un double envoi de préparation', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.preparer('preparer');
    composant.executerAction();
    composant.executerAction();
    composant.actualiser();
    http.expectOne(`${url}preparer/`).flush({ ...commande, statut: 'EN_PREPARATION' });
    http.expectNone(url);
  });
  it('affiche le refus du serveur et exige une actualisation', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.preparer('preparer');
    composant.executerAction();
    http.expectOne(`${url}preparer/`).flush({ mode_reception: ['Retrait uniquement.'] },
      { status: 400, statusText: 'Bad Request' });
    expect(composant.erreur()).toContain('Retrait uniquement.');
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.actionsDisponibles()).toEqual([]);
    composant.actualiser();
    await charger({ statut: 'CONFIRMEE' });
    expect(composant.actionsDisponibles()).toEqual(['preparer', 'annuler']);
  });
  it('ne relance pas automatiquement une annulation après une erreur réseau', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    composant.executerAction();
    http.expectOne(`${url}annuler/`).error(new ProgressEvent('error'));
    composant.preparer('annuler');
    composant.executerAction();
    expect(composant.verificationNecessaire()).toBe(true);
    http.expectNone(`${url}annuler/`);
  });
  it('refuse de confirmer une action si la commande locale a changé de statut', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.motif.setValue('Test');
    composant.preparer('annuler');
    composant.commande.set({ ...commande, statut: 'EN_ATTENTE' });
    composant.executerAction();
    expect(composant.verificationNecessaire()).toBe(true);
    http.expectNone(`${url}annuler/`);
  });
  it('annule la souscription en cours au changement de commande sans réutiliser la confirmation', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.preparer('preparer');
    composant.executerAction();
    const requete = http.expectOne(`${url}preparer/`);
    parametres.next(convertToParamMap({ id: autreId }));
    expect(requete.cancelled).toBe(true);
    http.expectOne(`/api/vendeur/commandes/${autreId}/`).flush({ ...commande, id: autreId });
    await fixture.whenStable();
    expect(composant.confirmation()).toBeNull();
    expect(composant.envoi()).toBe(false);
  });
  it('exige une vérification si le statut retourné ne correspond pas à l’action', async () => {
    await charger({ statut: 'CONFIRMEE' });
    composant.preparer('preparer');
    composant.executerAction();
    http.expectOne(`${url}preparer/`).flush({ ...commande, statut: 'CONFIRMEE' });
    expect(composant.verificationNecessaire()).toBe(true);
    expect(composant.actionsDisponibles()).toEqual([]);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../core/config/api.config';
import { Commande } from '../../../core/commandes/commandes.models';
import { MesCommandes } from './mes-commandes';

describe('Design mobile de Mes commandes', () => {
  let fixture: ComponentFixture<MesCommandes>;
  let http: HttpTestingController;
  const url = '/api/commandes/';
  const commande: Commande = {
    id:'11111111-1111-4111-8111-111111111111', numero_commande:'CMD-TEST-001', statut:'EN_ATTENTE', mode_reception:'RETRAIT_DEPOT',
    nom_destinataire:'Zale', telephone_contact:'771250585', adresse_livraison:'', commentaire_client:'', motif_refus_annulation:'',
    sous_total:'30000.00', frais_livraison:'0.00', total:'30000.00', date_commande:'2026-11-13T16:00:00Z', modifie_le:'2026-11-13T16:00:00Z', articles:[],
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports:[MesCommandes], providers:[
      provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:API_BASE_URL,useValue:'/api'},
    ] }).compileComponents();
    http=TestBed.inject(HttpTestingController);
    fixture=TestBed.createComponent(MesCommandes);
  });
  afterEach(()=>http.verify());
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  function requete(page=1) { return http.expectOne((r)=>r.url===url && r.params.get('page')===String(page)); }
  async function charger(results: readonly Commande[]=[commande], count=results.length, next: string|null=null, page=1): Promise<void> {
    const lecture=requete(page);
    expect(lecture.request.method).toBe('GET');
    expect(lecture.request.params.get('page_size')).toBe('10');
    lecture.flush({count,next,previous:page>1?'page=1':null,results});
    await fixture.whenStable();
  }
  function bouton(texte: string): HTMLButtonElement {
    const trouve=Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b)=>b.textContent?.trim()===texte);
    expect(trouve).toBeDefined(); return trouve!;
  }

  it('présente les données réelles et le total serveur sans calculer des statistiques locales', async () => {
    await charger([commande],23,'page=2');
    expect(element().querySelector('#titre-mes-commandes')?.textContent).toBe('Mes commandes');
    expect(element().querySelector('.entete p')?.textContent).toBe('Retrouvez vos commandes');
    expect(element().querySelectorAll('article.commande')).toHaveLength(1);
    expect(element().querySelector('.compteur')?.textContent).toContain('23 commande(s)');
    expect(element().querySelector('.entete-commande h3')?.textContent).toBe(commande.numero_commande);
    expect(element().querySelector('.reception')?.textContent).toContain('Retrait au dépôt');
    expect(element().querySelector('.total strong')?.textContent).toBe('30000.00');
    http.expectNone((r)=>r.method!=='GET');
  });
  it('associe chaque badge à son statut explicite et conserve les huit libellés', async () => {
    const libelles: Record<Commande['statut'],string>={EN_ATTENTE:'En attente',CONFIRMEE:'Confirmée',EN_PREPARATION:'En préparation',PRETE:'Prête',EXPEDIEE:'Expédiée',TERMINEE:'Terminée',REFUSEE:'Refusée',ANNULEE:'Annulée'};
    const statuts=Object.keys(libelles) as Commande['statut'][];
    await charger(statuts.map((statut,index)=>({...commande,id:`11111111-1111-4111-8111-11111111111${index}`,statut})));
    for(const statut of statuts) expect(element().querySelector(`.statut[data-statut="${statut}"]`)?.textContent).toBe(libelles[statut]);
  });
  it('ouvre le bon identifiant et distingue livraison et retrait', async () => {
    const autre={...commande,id:'22222222-2222-4222-8222-222222222222',numero_commande:'CMD-TEST-002',mode_reception:'LIVRAISON' as const};
    await charger([commande,autre]);
    const cartes=element().querySelectorAll('article.commande');
    expect(cartes[0].querySelector('.voir-detail')?.getAttribute('href')).toBe(`/commandes/${commande.id}`);
    expect(cartes[1].querySelector('.voir-detail')?.getAttribute('href')).toBe(`/commandes/${autre.id}`);
    expect(cartes[1].querySelector('.voir-detail')?.getAttribute('aria-label')).toBe('Voir le détail de la commande CMD-TEST-002');
    expect(cartes[1].querySelector('.reception')?.textContent).toContain('Livraison');
    expect(element().querySelector('article button')).toBeNull();
  });
  it('garde une liste vide distincte du chargement et une navigation de retour au catalogue', async () => {
    await charger([]);
    expect(element().querySelector('.vide h3')?.textContent).toBe('Aucune commande à afficher');
    expect(element().querySelector('.vide a[href="/catalogue"]')).not.toBeNull();
    expect(element().querySelector('article')).toBeNull();
    expect(bouton('Précédente').disabled).toBe(true);
    expect(bouton('Suivante').disabled).toBe(true);
    expect(element().querySelector('[role="alert"]')).toBeNull();
  });
  it('pagine depuis les boutons puis actualise depuis la première page', async () => {
    await charger([commande],11,'page=2');
    bouton('Suivante').click(); await charger([commande],11,null,2);
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 2');
    expect(bouton('Suivante').disabled).toBe(true);
    expect(bouton('Précédente').disabled).toBe(false);
    element().querySelector<HTMLButtonElement>('[aria-label="Actualiser mes commandes"]')!.click();
    await charger();
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 1');
  });
  it('affiche une erreur sans faux état vide et réessaie la page ayant échoué', async () => {
    await charger([commande],11,'page=2');
    bouton('Suivante').click();
    requete(2).flush({}, {status:503,statusText:'Service Unavailable'});
    await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger vos commandes.');
    expect(element().querySelector('.vide')).toBeNull();
    expect(element().querySelector('article')).toBeNull();
    bouton('Réessayer').click(); await charger([commande],11,null,2);
    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 2');
  });
  it('désactive l’actualisation pendant une lecture et ne garde pas les anciennes cartes', async () => {
    await fixture.whenStable();
    const actualiser=element().querySelector<HTMLButtonElement>('[aria-label="Actualiser mes commandes"]')!;
    expect(actualiser.disabled).toBe(true);
    expect(element().querySelector('[aria-busy="true"]')).not.toBeNull();
    actualiser.click(); await charger();
    actualiser.click(); await fixture.whenStable();
    expect(element().querySelector('article')).toBeNull();
    expect(actualiser.disabled).toBe(true);
    await charger();
    expect(actualiser.disabled).toBe(false);
  });
  it('ne présente plus le volet date et destinataire dans la liste', async () => {
    await charger();
    expect(element().querySelector('.informations')).toBeNull();
    expect(element().textContent).not.toContain('Date et destinataire');
    expect(element().querySelector('.voir-detail')?.getAttribute('href')).toBe(`/commandes/${commande.id}`);
    http.expectNone((r)=>r.url===url);
  });
});

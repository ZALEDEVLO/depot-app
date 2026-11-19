import { CatalogueService } from '../../../core/catalogue/catalogue.service';
import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import { Commande } from '../../../core/commandes/commandes.models';
import { DetailCommande } from './detail-commande';

describe('Design mobile du détail client de commande', () => {
  let fixture: ComponentFixture<DetailCommande>;
  let composant: DetailCommande;
  let http: HttpTestingController;
  let parametres: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const id='11111111-1111-4111-8111-111111111111';
  const autreId='22222222-2222-4222-8222-222222222222';
  const url=`/api/commandes/${id}/`;
  const annuler=`${url}annuler/`;
  const commande: Commande={
    id,numero_commande:'CMD-TEST-001',statut:'EN_ATTENTE',mode_reception:'RETRAIT_DEPOT',
    nom_destinataire:'Zale',telephone_contact:'771250585',adresse_livraison:'',commentaire_client:'Retrait demain.',motif_refus_annulation:'',
    sous_total:'30000.00',frais_livraison:'0.00',total:'30000.00',date_commande:'2026-11-13T16:00:00Z',modifie_le:'2026-11-13T17:00:00Z',
    articles:[{id:'33333333-3333-4333-8333-333333333333',produit_id:'44444444-4444-4444-8444-444444444444',reference_produit:'RIZ-001',nom_produit:'Sac de riz historique',unite_vente:'sac',quantite:'2.000',prix_unitaire:'15000.00',total_ligne:'30000.00'}],
  };
  beforeEach(async()=>{
    parametres=new BehaviorSubject(convertToParamMap({id}));
    await TestBed.configureTestingModule({imports:[DetailCommande],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
        { provide: CatalogueService, useValue: {
          obtenirProduit: (id: string) => of({
            id, reference:'LECTURE-ILLUSTRATION', nom:'Illustration du produit', description:'',
            prix:'0.00', stock:'0.000', unite_vente:'piece', quantite_minimale:'0.500', pas_quantite:'0.500',
            categorie:{id:'categorie',nom:'Categorie',description:'',image:null,ordre_affichage:0}, images:[],
          }),
        } },{provide:API_BASE_URL,useValue:'/api'}]}).compileComponents();
    vi.spyOn(TestBed.inject(ActivatedRoute),'paramMap','get').mockReturnValue(parametres.asObservable());
    http=TestBed.inject(HttpTestingController);
    fixture=TestBed.createComponent(DetailCommande); composant=fixture.componentInstance;
  });
  afterEach(()=>http.verify());
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  async function charger(contenu: Commande=commande): Promise<void> { http.expectOne(url).flush(contenu); await fixture.whenStable(); }
  function bouton(texte: string): HTMLButtonElement {
    const trouve=Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b)=>b.textContent?.trim()===texte);
    expect(trouve).toBeDefined(); return trouve!;
  }
  async function ouvrirAnnulation(): Promise<void> { element().querySelector<HTMLElement>('.annulation > summary')!.click(); await fixture.whenStable(); }

  it('présente les deux blocs et conserve le retour et le statut explicite',async()=>{
    await charger();
    expect(element().querySelector('#titre-detail')?.textContent).toBe('Ma commande');
    expect(element().querySelector('a.lien-retour[href="/commandes"]')).toBeNull();
    expect(Array.from(element().querySelectorAll('.fiche > .carte')).map((s)=>s.getAttribute('aria-labelledby'))).toEqual(['titre-articles','titre-montants']);
    expect(element().querySelector('#numero-commande')?.textContent).toBe(commande.numero_commande);
    expect(element().querySelector('.statut')?.getAttribute('data-statut')).toBe('EN_ATTENTE');
    expect(element().querySelector('.statut')?.getAttribute('aria-label')).toBe('Statut : En attente');
    expect(element().querySelector('.reception, .identite, .mode-reception')).toBeNull();
    expect(element().querySelector('img')).toBeNull();
    http.expectNone((r)=>r.method!=='GET');
  });
  it('affiche les valeurs historiques fractionnaires et les montants reçus sans recalcul',async()=>{
    await charger({...commande,sous_total:'3375.00',frais_livraison:'100.00',total:'3475.00',articles:[{...commande.articles[0],quantite:'0.500',prix_unitaire:'6750.00',total_ligne:'3375.00'}]});
    expect(element().querySelector('.designation h4')?.textContent).toBe('Sac de riz historique');
    expect(element().querySelector('.prix-ligne')?.textContent).toBe('0.500 sac × 6750.00');
    expect(element().querySelector('.total-ligne')?.textContent).toContain('3375.00');
    expect(element().querySelector('.montants .total')?.textContent).toBe('3475.00');
    expect(element().querySelector('.montants')?.textContent).toContain('100.00');
    expect(element().querySelector('.article input, .article button')).toBeNull();
    http.expectNone((r)=>r.method!=='GET');
  });
  it('retire coordonnées et dates de la vue tout en conservant les données de commande',async()=>{
    await charger({...commande,mode_reception:'LIVRAISON',adresse_livraison:'Adresse de test Bâtiment B',date_commande:'2026-11-13T16:00:00+03:00',modifie_le:'2026-11-13T17:00:00+03:00'});
    expect(element().querySelector('.reception, .identite, .date-creation, .modification-date, .mode-reception')).toBeNull();
    for(const texte of ['Zale','771250585','Adresse de test','Retrait demain.','13/11/2026']) expect(element().textContent).not.toContain(texte);
    expect(composant.commande()?.nom_destinataire).toBe('Zale');
    expect(composant.commande()?.telephone_contact).toBe('771250585');
    expect(composant.commande()?.adresse_livraison).toBe('Adresse de test Bâtiment B');
    expect(composant.commande()?.date_commande).toBe('2026-11-13T16:00:00+03:00');
    expect(composant.commande()?.commentaire_client).toBe('Retrait demain.');
  });
  it('ne propose aucune annulation hors attente ou après résultat incertain',async()=>{
    await charger();
    const statuts: Commande['statut'][]=['CONFIRMEE','EN_PREPARATION','PRETE','EXPEDIEE','TERMINEE','REFUSEE','ANNULEE'];
    for(const statut of statuts) {
      composant.commande.set({...commande,statut}); await fixture.whenStable();
      expect(element().querySelector('.annulation')).toBeNull();
    }
    composant.commande.set(commande); composant.verificationNecessaire.set(true); await fixture.whenStable();
    expect(element().querySelector('.annulation')).toBeNull();
    expect(element().querySelector('.avertissement')).not.toBeNull();
    http.expectNone(annuler);
  });
  it('ouvre la demande sans envoi et permet de conserver la commande',async()=>{
    await charger();
    expect(element().querySelector<HTMLDetailsElement>('.annulation')?.open).toBe(false);
    await ouvrirAnnulation(); http.expectNone(annuler);
    element().querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    await fixture.whenStable(); http.expectNone(annuler);
    expect(element().querySelector('.confirmation')?.textContent).toContain(commande.numero_commande);
    bouton('Conserver la commande').click(); await fixture.whenStable();
    expect(element().querySelector('.confirmation')).toBeNull();
    http.expectNone(annuler);
  });
  it('envoie uniquement le motif confirmé, bloque le double clic et montre le motif enregistré',async()=>{
    await charger(); await ouvrirAnnulation();
    const champ=element().querySelector<HTMLTextAreaElement>('#motif')!;
    champ.value='  Changement de programme.  '; champ.dispatchEvent(new Event('input',{bubbles:true}));
    element().querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); await fixture.whenStable();
    composant.formulaire.controls.motif.setValue('Autre motif non confirmé');
    bouton('Confirmer l’annulation').click(); composant.confirmerAnnulation();
    const requete=http.expectOne(annuler);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({motif:'Changement de programme.'});
    await fixture.whenStable(); expect(bouton('Actualiser le détail').disabled).toBe(true);
    requete.flush({...commande,statut:'ANNULEE',motif_refus_annulation:'Changement de programme.'}); await fixture.whenStable();
    expect(element().querySelector('.annulation')).toBeNull();
    expect(element().querySelector('.motif-enregistre')?.textContent).toBe('Changement de programme.');
    expect(element().querySelector('[role="status"]')?.textContent).toContain('La commande a été annulée.');
    http.expectNone(annuler);
  });
  it('bloque après une erreur réseau et permet une lecture explicite depuis Actualiser',async()=>{
    await charger(); composant.preparerAnnulation(); composant.confirmerAnnulation();
    http.expectOne(annuler).error(new ProgressEvent('error')); await fixture.whenStable();
    expect(element().querySelector('.annulation')).toBeNull();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Actualisez le détail');
    expect(element().querySelector('.avertissement')).not.toBeNull();
    http.expectNone(annuler);
    bouton('Actualiser le détail').click(); await charger({...commande,statut:'CONFIRMEE'});
    expect(element().querySelector('.avertissement')).toBeNull();
    expect(element().querySelector('.statut')?.textContent).toBe('Confirmée');
  });
  it('gère les articles absents et efface une confirmation au changement de commande',async()=>{
    await charger({...commande,articles:[]});
    expect(element().querySelector('.articles')?.textContent).toContain('Aucun article n’a été renvoyé');
    expect(element().querySelector('.article')).toBeNull();
    composant.preparerAnnulation(); expect(composant.confirmation()).toBe(true);
    parametres.next(convertToParamMap({id:autreId}));
    http.expectOne(`/api/commandes/${autreId}/`).flush({...commande,id:autreId,numero_commande:'CMD-TEST-002',statut:'CONFIRMEE'}); await fixture.whenStable();
    expect(element().querySelector('#numero-commande')?.textContent).toBe('CMD-TEST-002');
    expect(element().textContent).not.toContain('CMD-TEST-001');
    expect(composant.confirmation()).toBe(false);
    expect(element().querySelector('.annulation')).toBeNull();
    http.expectNone(annuler);
  });
});

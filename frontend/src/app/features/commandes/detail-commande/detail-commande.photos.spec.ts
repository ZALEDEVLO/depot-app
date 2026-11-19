import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import { Commande } from '../../../core/commandes/commandes.models';
import { Produit } from '../../../core/catalogue/catalogue.models';
import { DetailCommande } from './detail-commande';

describe('Photos du détail client sans altération de la commande',()=>{
  let fixture: ComponentFixture<DetailCommande>;
  let composant: DetailCommande;
  let http: HttpTestingController;
  const id='11111111-1111-4111-8111-111111111111';
  const produitId='44444444-4444-4444-8444-444444444444';
  const autreProduitId='55555555-5555-4555-8555-555555555555';
  const url=`/api/commandes/${id}/`;
  const photoUrl=`/api/catalogue/produits/${produitId}/`;
  const commande: Commande={
    id,numero_commande:'CMD-PHOTO-001',statut:'EN_ATTENTE',mode_reception:'RETRAIT_DEPOT',nom_destinataire:'Client historique',telephone_contact:'770000000',adresse_livraison:'',commentaire_client:'',motif_refus_annulation:'',
    sous_total:'3375.00',frais_livraison:'100.00',total:'3475.00',date_commande:'2026-11-13T16:00:00Z',modifie_le:'2026-11-13T16:00:00Z',
    articles:[{id:'33333333-3333-4333-8333-333333333333',produit_id:produitId,reference_produit:'HISTORIQUE',nom_produit:'Sprite historique',unite_vente:'pack',quantite:'0.500',prix_unitaire:'6750.00',total_ligne:'3375.00'}],
  };
  function produit(idProduit=produitId): Produit {
    return {id:idProduit,reference:'ACTUEL',nom:'Autre nom actuel',description:'',prix:'99.99',stock:'0.000',unite_vente:'autre',quantite_minimale:'9.000',pas_quantite:'3.000',categorie:{id:'cat',nom:'Actuelle',description:'',image:null,ordre_affichage:0},images:[{id:'photo',image:`/media/${idProduit}.jpg`,texte_alternatif:'Illustration actuelle',ordre_affichage:0,est_principale:true}]};
  }
  beforeEach(async()=>{
    await TestBed.configureTestingModule({imports:[DetailCommande],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:API_BASE_URL,useValue:'/api'}]}).compileComponents();
    const parametres=new BehaviorSubject(convertToParamMap({id}));
    vi.spyOn(TestBed.inject(ActivatedRoute),'paramMap','get').mockReturnValue(parametres.asObservable());
    http=TestBed.inject(HttpTestingController); fixture=TestBed.createComponent(DetailCommande); composant=fixture.componentInstance;
  });
  afterEach(()=>http.verify());
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  function recevoir(contenu: Commande=commande): void { http.expectOne(url).flush(contenu); fixture.detectChanges(); }

  it('ajoute une vraie miniature sans changer les deux cartes et les données historiques',async()=>{
    recevoir(); const lecture=http.expectOne(photoUrl); expect(lecture.request.method).toBe('GET'); lecture.flush(produit()); await fixture.whenStable();
    expect(element().querySelectorAll('.fiche > .carte')).toHaveLength(2);
    expect(element().querySelector('.article img')?.getAttribute('src')).toContain(`/media/${produitId}.jpg`);
    expect(element().querySelector('.designation h4')?.textContent).toBe('Sprite historique');
    expect(element().querySelector('.prix-ligne')?.textContent).toBe('0.500 pack × 6750.00');
    expect(element().querySelector('.total-ligne')?.textContent).toContain('3375.00');
    expect(element().querySelector('.montants .total')?.textContent).toBe('3475.00');
    expect(element().textContent).not.toContain('Autre nom actuel');
    expect(element().querySelector('.article input, .article button')).toBeNull();
    http.expectNone((r)=>r.method!=='GET');
  });
  it('une photo refusée ne bloque pas la lecture ou une annulation autorisée',async()=>{
    recevoir(); http.expectOne(photoUrl).flush({}, {status:403,statusText:'Forbidden'}); await fixture.whenStable();
    expect(element().querySelector('.article img')).toBeNull();
    expect(element().querySelector('.article [role="img"]')).not.toBeNull();
    expect(element().querySelector('.montants .total')?.textContent).toBe('3475.00');
    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(composant.verificationNecessaire()).toBe(false); expect(composant.peutAnnuler()).toBe(true);
    http.expectNone(photoUrl);
  });
  it('associe chaque miniature au bon produit et ne lit rien pour une liste d’articles vide',async()=>{
    recevoir({...commande,articles:[commande.articles[0],{...commande.articles[0],id:'66666666-6666-4666-8666-666666666666',produit_id:autreProduitId,nom_produit:'Deuxième produit historique'}]});
    http.expectOne(photoUrl).flush(produit());
    http.expectOne(`/api/catalogue/produits/${autreProduitId}/`).flush(produit(autreProduitId)); await fixture.whenStable();
    const lignes=element().querySelectorAll('.article');
    expect(lignes[0].querySelector('img')?.getAttribute('src')).toContain(produitId);
    expect(lignes[1].querySelector('img')?.getAttribute('src')).toContain(autreProduitId);
    composant.actualiser(); recevoir({...commande,articles:[]}); await fixture.whenStable();
    expect(element().querySelector('app-photo-produit-commande')).toBeNull();
    http.expectNone((r)=>r.url.includes('/catalogue/produits/'));
  });
  it('conserve la requête d’annulation et ses données sans relire ni modifier les prix',async()=>{
    recevoir(); http.expectOne(photoUrl).flush(produit()); await fixture.whenStable();
    composant.formulaire.controls.motif.setValue('  Demande du client.  '); composant.preparerAnnulation();
    http.expectNone(`${url}annuler/`); composant.confirmerAnnulation();
    const annulation=http.expectOne(`${url}annuler/`); expect(annulation.request.method).toBe('POST');
    expect(annulation.request.body).toEqual({motif:'Demande du client.'});
    annulation.flush({...commande,statut:'ANNULEE',motif_refus_annulation:'Demande du client.'}); await fixture.whenStable();
    expect(element().querySelector('.statut')?.textContent).toBe('Annulée');
    expect(element().querySelector('.montants .total')?.textContent).toBe('3475.00');
    expect(element().querySelector('.annulation')).toBeNull();
    http.expectNone((r)=>r.url.includes('/catalogue/produits/'));
  });
});

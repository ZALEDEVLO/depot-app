import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../../core/config/api.config';
import { Produit } from '../../../../core/catalogue/catalogue.models';
import { PhotoProduitCommande } from './photo-produit-commande';

describe('Photo actuelle de produit dans une commande',()=>{
  let fixture: ComponentFixture<PhotoProduitCommande>;
  let http: HttpTestingController;
  const id='44444444-4444-4444-8444-444444444444';
  const autreId='55555555-5555-4555-8555-555555555555';
  const url=`/api/catalogue/produits/${id}/`;
  const produit: Produit={
    id,reference:'PRODUIT',nom:'Produit actuel',description:'',prix:'99.00',stock:'1.000',unite_vente:'pack',quantite_minimale:'0.500',pas_quantite:'0.500',
    categorie:{id:'cat',nom:'Boissons',description:'',image:null,ordre_affichage:0},
    images:[{id:'secondaire',image:'/media/secondaire.jpg',texte_alternatif:'Autre photo',ordre_affichage:0,est_principale:false},{id:'principale',image:'/media/principale.jpg',texte_alternatif:'Photo du produit',ordre_affichage:1,est_principale:true}],
  };
  beforeEach(async()=>{
    await TestBed.configureTestingModule({imports:[PhotoProduitCommande],providers:[provideHttpClient(),provideHttpClientTesting(),{provide:API_BASE_URL,useValue:'/api'}]}).compileComponents();
    http=TestBed.inject(HttpTestingController); fixture=TestBed.createComponent(PhotoProduitCommande);
  });
  afterEach(()=>http.verify());
  function demarrer(produitId=id): void {
    fixture.componentRef.setInput('produitId',produitId); fixture.componentRef.setInput('nomProduit','Nom historique'); fixture.detectChanges();
  }
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  async function repondre(contenu: Produit=produit): Promise<void> {
    const requete=http.expectOne(url); expect(requete.request.method).toBe('GET'); requete.flush(contenu); await fixture.whenStable();
  }
  it('consulte le bon produit et privilégie sa photo principale',async()=>{
    demarrer(); await repondre();
    const image=element().querySelector<HTMLImageElement>('img')!;
    expect(image.getAttribute('src')).toContain('/media/principale.jpg');
    expect(image.alt).toBe('Photo actuelle du produit : Photo du produit');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.title).toContain('à titre d’illustration');
    http.expectNone((r)=>r.method!=='GET');
  });
  it('utilise une autre image si aucune principale n’existe',async()=>{
    demarrer(); await repondre({...produit,images:produit.images.map((i)=>({...i,est_principale:false}))});
    expect(element().querySelector('img')?.getAttribute('src')).toContain('/media/secondaire.jpg');
  });
  it('affiche un remplacement si aucune image n’est enregistrée',async()=>{
    demarrer(); await repondre({...produit,images:[]});
    expect(element().querySelector('img')).toBeNull();
    expect(element().querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Photo indisponible pour Nom historique');
  });
  it('tolère une lecture refusée sans nouvelle tentative automatique',async()=>{
    demarrer(); http.expectOne(url).flush({}, {status:403,statusText:'Forbidden'}); await fixture.whenStable();
    expect(element().querySelector('img')).toBeNull();
    expect(element().textContent).toContain('Photo indisponible'); http.expectNone(url);
  });
  it('essaie la photo suivante après erreur puis revient au remplacement sans boucle',async()=>{
    demarrer(); await repondre();
    element().querySelector('img')!.dispatchEvent(new Event('error')); await fixture.whenStable();
    expect(element().querySelector('img')?.getAttribute('src')).toContain('/media/secondaire.jpg');
    element().querySelector('img')!.dispatchEvent(new Event('error')); await fixture.whenStable();
    expect(element().querySelector('img')).toBeNull(); http.expectNone(url);
  });
  it('refuse une réponse appartenant à un autre produit',async()=>{
    demarrer(); await repondre({...produit,id:autreId});
    expect(element().querySelector('img')).toBeNull();
  });
  it('annule la lecture précédente quand le produit change',async()=>{
    demarrer(); const ancienne=http.expectOne(url);
    fixture.componentRef.setInput('produitId',autreId); fixture.detectChanges();
    expect(ancienne.cancelled).toBe(true);
    http.expectOne(`/api/catalogue/produits/${autreId}/`).flush({...produit,id:autreId,images:[]}); await fixture.whenStable();
    expect(element().querySelector('img')).toBeNull();
  });
  it('ne consulte pas le catalogue pour un identifiant invalide et annule au démontage',async()=>{
    demarrer('invalide'); await fixture.whenStable();
    http.expectNone((r)=>r.url.includes('/catalogue/'));
    fixture.componentRef.setInput('produitId',id); fixture.detectChanges();
    const lecture=http.expectOne(url); fixture.destroy(); expect(lecture.cancelled).toBe(true);
  });
});

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../core/config/api.config';
import {
  Panier as ModelePanier,
} from '../../core/panier/panier.models';

import { Panier } from './panier';
import { Produit } from '../../core/catalogue/catalogue.models';

describe('Design mobile et raccordements du panier', () => {
  let fixture: ComponentFixture<Panier>;
  let composant: Panier;
  let httpTesting: HttpTestingController;

  const urlPanier = '/api/panier/';
  const ligneId =
    '22222222-2222-4222-8222-222222222222';

  const urlLigne =
    `/api/panier/lignes/${ligneId}/`;

  const panierVide: ModelePanier = {
    panier_id: '11111111-1111-4111-8111-111111111111',
    nombre_lignes: 0,
    articles: [],
    total: '0.00',
    peut_commander: false,
  };

  const panierRempli: ModelePanier = {
    ...panierVide,
    nombre_lignes: 1,
    articles: [
      {
        ligne_id: ligneId,
        produit_id: '33333333-3333-4333-8333-333333333333',
        reference: 'RIZ-001',
        nom: 'Sac de riz',
        unite_vente: 'sac',
        quantite: '2.000',
        prix_unitaire: '15000.00',
        total_ligne: '30000.00',
        disponible: true,
      },
    ],
    total: '30000.00',
    peut_commander: true,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Panier],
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

    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(Panier);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const produitId = panierRempli.articles[0].produit_id;
  const urlDetail = `/api/catalogue/produits/${produitId}/`;
  const detail: Produit = {
    id:produitId,reference:'ACTUEL',nom:'Nom actuel du catalogue',description:'',prix:'1.00',stock:'100.000',
    unite_vente:'autre',quantite_minimale:'1.000',pas_quantite:'1.000',
    categorie:{id:'categorie',nom:'Alimentation',description:'',image:null,ordre_affichage:0},
    images:[{id:'photo',image:'/media/riz.jpg',texte_alternatif:'Photo du sac',ordre_affichage:0,est_principale:true}],
  };
  async function charger(contenu: ModelePanier = panierRempli, metadonnees: Produit = detail): Promise<void> {
    httpTesting.expectOne(urlPanier).flush(contenu);
    for (const id of new Set(contenu.articles.map((a)=>a.produit_id))) {
      const requete=httpTesting.expectOne(`/api/catalogue/produits/${id}/`);
      expect(requete.request.method).toBe('GET');
      requete.flush({...metadonnees,id});
    }
    await fixture.whenStable();
  }
  function bouton(texte: string): HTMLButtonElement {
    const resultat=Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find((b)=>b.textContent?.trim()===texte);
    expect(resultat).toBeDefined(); return resultat!;
  }
  function pas(sens: -1 | 1): HTMLButtonElement {
    return element().querySelectorAll<HTMLButtonElement>('.quantite button')[sens===-1?0:1];
  }

  it('présente un panier vide sans créer de ligne ou charger de faux produits', async () => {
    await charger(panierVide);
    expect(element().querySelector('.vide h3')?.textContent).toBe('Votre panier est vide');
    expect(element().querySelector('.vide a[href="/catalogue"]')).not.toBeNull();
    expect(element().querySelector('article')).toBeNull();
    expect(element().querySelector('.resume')).toBeNull();
    httpTesting.expectNone((r)=>r.url.includes('/catalogue/produits/'));
  });
  it('présente photo à gauche, contenu et contrôles à droite, puis le récapitulatif', async () => {
    await charger();
    const ligne=element().querySelector('.ligne')!;
    expect(Array.from(ligne.children).map((e)=>e.className)).toEqual(['photo','contenu-ligne']);
    expect(ligne.querySelector('h3')?.textContent).toBe('Sac de riz');
    expect(ligne.querySelector('.prix')?.textContent).toContain('15000.00 / sac');
    expect(element().querySelector('.compteur')?.textContent).toContain('1 article(s)');
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('30 000 FCFA');
    expect(element().querySelector('.frais')?.textContent).toBe('Frais de livraison précisés à la commande');
    expect(element().querySelector('.commander[href="/commandes/nouvelle"]')).not.toBeNull();
    expect(element().querySelector('.continuer[href="/catalogue"]')).not.toBeNull();
    expect(element().querySelector('button[type="submit"]')).toBeNull();
  });
  it('utilise les détails pour la photo sans remplacer nom, prix ou total du panier', async () => {
    await charger();
    const image=element().querySelector<HTMLImageElement>('.photo img')!;
    expect(image.getAttribute('src')).toContain('/media/riz.jpg');
    expect(image.alt).toBe('Photo du sac');
    expect(element().textContent).not.toContain('Nom actuel du catalogue');
    expect(element().querySelector('.prix')?.textContent).toContain('15000.00 / sac');
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('30 000 FCFA');
  });
  it('augmente de deux à trois indépendamment de l’ancien pas produit', async () => {
    await charger(panierRempli, { ...detail, pas_quantite: '0.125', quantite_minimale: '0.125' });
    pas(1).click();
    const requete = httpTesting.expectOne(urlLigne);
    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual({ quantite: '3' });
    requete.flush({
      ...panierRempli,
      articles: [{ ...panierRempli.articles[0], quantite: '3.000', total_ligne: '45000.00' }],
      total: '45000.00',
    });
    await fixture.whenStable();
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('45 000 FCFA');
    httpTesting.expectNone(urlDetail);
  });
  it('ne diminue pas sous la demi-unité et ne transforme pas moins en suppression', async () => {
    await charger({
      ...panierRempli,
      articles: [{ ...panierRempli.articles[0], quantite: '0.500', total_ligne: '7500.00' }],
      total: '7500.00',
    }, { ...detail, quantite_minimale: '2.000' });
    expect(pas(-1).disabled).toBe(true);
    pas(-1).click();
    httpTesting.expectNone(urlLigne);
    expect(element().querySelector('input')?.getAttribute('id')).toBe(`quantite-panier-${ligneId}`);
    expect(element().querySelector('label')?.getAttribute('for')).toBe(`quantite-panier-${ligneId}`);
  });
  it('applique une demi-unité saisie avec virgule sans répéter la soumission', async () => {
    await charger();
    const champ = element().querySelector<HTMLInputElement>('.quantite input')!;
    champ.value = '0,5';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.dispatchEvent(new Event('change', { bubbles: true }));
    const requete = httpTesting.expectOne(urlLigne);
    expect(requete.request.method).toBe('PATCH');
    expect(requete.request.body).toEqual({ quantite: '0.5' });
    requete.flush({
      ...panierRempli,
      articles: [{ ...panierRempli.articles[0], quantite: '0.500', total_ligne: '7500.00' }],
      total: '7500.00',
    });
    await fixture.whenStable();
    const evenement = new Event('submit', { bubbles: true, cancelable: true });
    element().querySelector('form')!.dispatchEvent(evenement);
    expect(evenement.defaultPrevented).toBe(true);
    httpTesting.expectNone(urlLigne);
  });
  it('retire la bonne ligne depuis Retirer et reçoit le panier vide', async () => {
    await charger(); bouton('Retirer').click();
    const requete=httpTesting.expectOne(urlLigne);
    expect(requete.request.method).toBe('DELETE'); requete.flush(panierVide);
    await fixture.whenStable();
    expect(element().querySelector('.vide')).not.toBeNull();
    expect(element().querySelector('.ligne')).toBeNull();
  });
  it('ne propose pas de passage de commande pour un panier non commandable', async () => {
    await charger({...panierRempli,peut_commander:false,articles:[{...panierRempli.articles[0],disponible:false}]});
    expect(element().querySelector('a[href="/commandes/nouvelle"]')).toBeNull();
    expect(element().querySelector('.indisponible')?.textContent).toContain('Cette ligne nécessite une vérification.');
    expect(element().textContent).toContain('Ce panier ne peut pas être commandé en l’état.');
  });
  it('bloque opérations et commande après un résultat réseau incertain sans répétition', async () => {
    await charger(); bouton('Retirer').click();
    httpTesting.expectOne(urlLigne).error(new ProgressEvent('error')); await fixture.whenStable();
    expect(composant.actualisationNecessaire()).toBe(true);
    expect(element().querySelector<HTMLFieldSetElement>('fieldset')?.disabled).toBe(true);
    expect(element().querySelector('a[href="/commandes/nouvelle"]')).toBeNull();
    composant.ajuster(panierRempli.articles[0],1); composant.retirer(ligneId); httpTesting.expectNone(urlLigne);
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Actualisez le panier');
  });
  it('remplace une photo en échec sans bloquer la saisie ou la commande', async () => {
    await charger();
    element().querySelector('.photo img')!.dispatchEvent(new Event('error')); await fixture.whenStable();
    expect(element().querySelector('.photo img')).toBeNull();
    expect(element().querySelector('.sans-photo')).not.toBeNull();
    expect(element().querySelector('a[href="/commandes/nouvelle"]')).not.toBeNull();
    expect(composant.actualisationNecessaire()).toBe(false);
    expect(pas(1).disabled).toBe(false);
  });
  it('si les détails sont refusés, désactive le pas inconnu mais garde panier et suppression', async () => {
    httpTesting.expectOne(urlPanier).flush(panierRempli);
    httpTesting.expectOne(urlDetail).flush({}, {status:404,statusText:'Not Found'}); await fixture.whenStable();
    expect(pas(1).disabled).toBe(true); expect(pas(-1).disabled).toBe(true);
    expect(element().querySelector('input')).not.toBeNull();
    expect(bouton('Retirer').disabled).toBe(false);
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('30 000 FCFA');
    expect(element().querySelector('a[href="/commandes/nouvelle"]')).not.toBeNull();
    httpTesting.expectNone(urlDetail);
  });
  it('ne réutilise pas la photo ou le pas d’un autre identifiant de produit', async () => {
    httpTesting.expectOne(urlPanier).flush(panierRempli);
    httpTesting.expectOne(urlDetail).flush({...detail,id:'autre-produit'}); await fixture.whenStable();
    expect(element().querySelector('.photo img')).toBeNull();
    expect(pas(1).disabled).toBe(true);
    expect(element().querySelector('.prix')?.textContent).toContain('15000.00 / sac');
  });
  it('préserve la confirmation de vidage depuis les boutons réels', async () => {
    await charger(); bouton('Vider le panier').click(); await fixture.whenStable();
    httpTesting.expectNone(urlPanier);
    bouton('Annuler').click(); await fixture.whenStable();
    expect(element().querySelector('.confirmation')).toBeNull();
    bouton('Vider le panier').click(); await fixture.whenStable();
    bouton('Confirmer le vidage').click();
    const requete=httpTesting.expectOne(urlPanier); expect(requete.request.method).toBe('DELETE');
    requete.flush(panierVide); await fixture.whenStable();
    expect(element().querySelector('.vide')).not.toBeNull();
  });
  it('empêche les doubles clics sur plus et ne recalcule pas le total en attendant', async () => {
    await charger(); pas(1).click(); pas(1).click();
    const requete=httpTesting.expectOne(urlLigne);
    expect(requete.request.body).toEqual({quantite:'3'});
    await fixture.whenStable();
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('30 000 FCFA');
    expect(element().querySelector('a[href="/commandes/nouvelle"]')).toBeNull();
    requete.flush({...panierRempli,total:'45000.00',articles:[{...panierRempli.articles[0],quantite:'3.000'}]});
    await fixture.whenStable();
    expect(element().querySelector('.total strong')?.textContent?.replace(/\s/g, ' ')).toBe('45 000 FCFA');
  });
});

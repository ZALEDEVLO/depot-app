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
  ModificationProduitVendeurPage,
} from './modification-produit-vendeur';

describe('ModificationProduitVendeurPage', () => {
  let fixture: ComponentFixture<ModificationProduitVendeurPage>;
  let composant: ModificationProduitVendeurPage;
  let httpTesting: HttpTestingController;

  let parametres:
    BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const id = '11111111-1111-4111-8111-111111111111';
  const autreId = '22222222-2222-4222-8222-222222222222';
  const categorieId = '33333333-3333-4333-8333-333333333333';
  const autreCategorieId = '44444444-4444-4444-8444-444444444444';

  const base = '/api/vendeur/catalogue';
  const url = `${base}/produits/${id}/`;

  const produit = {
    id,
    categorie_id: categorieId,
    categorie_nom: 'Alimentation',
    reference: 'RIZ-001',
    nom: 'Sac de riz',
    description: 'Produit test',
    prix: '15000.00',
    stock: '10.000',
    unite_vente: 'sac',
    quantite_minimale: '1.000',
    pas_quantite: '0.500',
    seuil_alerte_stock: '2.000',
    publie: false,
    archive: false,
    images: [],
    cree_le: '2026-11-14T09:00:00Z',
    modifie_le: '2026-11-14T09:00:00Z',
  };

  beforeEach(async () => {
    parametres = new BehaviorSubject(convertToParamMap({ id }));

    await TestBed.configureTestingModule({
      imports: [ModificationProduitVendeurPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    vi.spyOn(
      TestBed.inject(ActivatedRoute),
      'paramMap',
      'get',
    ).mockReturnValue(parametres.asObservable());

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModificationProduitVendeurPage);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function lectureProduit(identifiant = id) {
    return httpTesting.expectOne(
      (demande) =>
        demande.method === 'GET' &&
        demande.url === `${base}/produits/${identifiant}/`,
    );
  }

  function lectureCategories() {
    return httpTesting.expectOne(
      (demande) =>
        demande.method === 'GET' &&
        demande.url === `${base}/categories/`,
    );
  }

  async function charger(
    modifications: Partial<typeof produit> = {},
    categorieActive = true,
  ): Promise<void> {
    lectureProduit().flush({
      ...produit,
      ...modifications,
    });

    lectureCategories().flush({
      count: 2,
      next: null,
      previous: null,
      results: [
        {
          id: categorieId,
          nom: 'Alimentation',
          active: categorieActive,
        },
        {
          id: autreCategorieId,
          nom: 'Boissons',
          active: true,
        },
      ],
    });

    await fixture.whenStable();
  }

  function modification() {
    return httpTesting.expectOne(
      (demande) =>
        demande.method === 'PATCH' &&
        demande.url === url,
    );
  }

  function aucuneModification(): void {
    httpTesting.expectNone(
      (demande) => demande.method === 'PATCH',
    );
  }

  it('affiche le chargement puis préremplit le formulaire', async () => {
    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Chargement du produit et des catégories',
    );

    await charger();

    expect(composant.formulaire.getRawValue()).toEqual({
      categorie_id: categorieId,
      reference: 'RIZ-001',
      nom: 'Sac de riz',
      description: 'Produit test',
      prix: '15000.00',
      unite_vente: 'sac',
      seuil_alerte_stock: '2.000',
    });

    expect(
      element().querySelector('[formControlName="stock"]'),
    ).toBeNull();

    expect(
      element().querySelector('[formControlName="stock_initial"]'),
    ).toBeNull();

    expect(composant.categoriesActives().length).toBe(2);
  });

  it('conserve une catégorie inactive sans la renvoyer', async () => {
    await charger({}, false);

    expect(element().textContent).toContain(
      'La catégorie actuelle est inactive',
    );

    composant.formulaire.controls.nom.setValue('Nouveau nom');
    composant.enregistrer();

    const requete = modification();

    expect(requete.request.body).toEqual({
      nom: 'Nouveau nom',
    });

    requete.flush({
      ...produit,
      nom: 'Nouveau nom',
    });

    await fixture.whenStable();
  });

  it('envoie uniquement la catégorie lors de son changement', async () => {
    await charger();

    composant.formulaire.controls.categorie_id.setValue(
      autreCategorieId,
    );

    composant.enregistrer();

    const requete = modification();

    expect(requete.request.body).toEqual({
      categorie_id: autreCategorieId,
    });

    requete.flush({
      ...produit,
      categorie_id: autreCategorieId,
      categorie_nom: 'Boissons',
    });

    await fixture.whenStable();
  });

  it('interdit toute modification d’un produit archivé', async () => {
    await charger({ archive: true });

    expect(element().textContent).toContain(
      'Ce produit est archivé et ne peut pas être modifié.',
    );

    expect(element().querySelector('form')).toBeNull();

    composant.formulaire.controls.nom.setValue('Interdit');
    composant.enregistrer();

    aucuneModification();
  });

  it('n’envoie rien pour des valeurs inchangées ou décimalement équivalentes', async () => {
    await charger();

    composant.formulaire.controls.prix.setValue('15000,0');
    composant.formulaire.controls.seuil_alerte_stock.setValue('2,0');

    composant.enregistrer();

    expect(composant.information()).toBe(
      'Aucune modification à enregistrer.',
    );

    aucuneModification();
  });

  it('refuse les champs obligatoires vides et les décimaux invalides', async () => {
    await charger();

    composant.formulaire.controls.nom.setValue('   ');
    composant.enregistrer();

    expect(composant.formulaire.controls.nom.invalid).toBe(true);

    composant.formulaire.controls.nom.setValue('Valide');

    for (const valeur of ['-1', '1.001', '12345678901.00']) {
      composant.formulaire.controls.prix.setValue(valeur);
      composant.enregistrer();

      expect(composant.formulaire.controls.prix.invalid).toBe(true);
    }

    composant.formulaire.controls.prix.setValue('15000.00');
    composant.formulaire.controls.seuil_alerte_stock.setValue('-1');

    composant.enregistrer();

    expect(
      composant.formulaire.controls.seuil_alerte_stock.invalid,
    ).toBe(true);

    aucuneModification();
  });

  it('envoie seulement les différences et bloque les doubles envois', async () => {
    await charger();

    composant.formulaire.controls.nom.setValue(' Nouveau nom ');
    composant.formulaire.controls.prix.setValue('17500,50');

    composant.enregistrer();
    composant.enregistrer();
    composant.recharger();

    const requete = modification();

    expect(requete.request.body).toEqual({
      nom: 'Nouveau nom',
      prix: '17500.50',
    });

    expect(composant.formulaire.disabled).toBe(true);

    requete.flush({
      ...produit,
      nom: 'Nouveau nom',
      prix: '17500.50',
    });

    await fixture.whenStable();

    expect(composant.produit()?.prix).toBe('17500.50');
    expect(composant.produit()?.stock).toBe('10.000');
    expect(composant.envoi()).toBe(false);

    expect(composant.information()).toContain(
      'ont été enregistrées',
    );

    composant.enregistrer();
    aucuneModification();
  });

  it('affiche un refus métier sans perdre la saisie', async () => {
    await charger();

    composant.formulaire.controls.reference.setValue('REF-DUPLIQUEE');
    composant.enregistrer();

    modification().flush(
      { reference: ['Cette référence existe déjà.'] },
      { status: 400, statusText: 'Bad Request' },
    );

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'Cette référence existe déjà.',
    );

    expect(composant.formulaire.controls.reference.value).toBe(
      'REF-DUPLIQUEE',
    );

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.envoi()).toBe(false);
  });

  it('bloque après erreur réseau et recharge sans renvoyer la modification', async () => {
    await charger();

    composant.formulaire.controls.nom.setValue('Nom incertain');
    composant.enregistrer();

    modification().error(new ProgressEvent('error'));

    await fixture.whenStable();

    expect(composant.verificationNecessaire()).toBe(true);

    composant.enregistrer();
    aucuneModification();

    composant.recharger();

    await charger({ nom: 'Nom enregistré sur le serveur' });

    expect(composant.verificationNecessaire()).toBe(false);
    expect(composant.formulaire.controls.nom.value).toBe(
      'Nom enregistré sur le serveur',
    );

    aucuneModification();
  });

  it('bloque un identifiant invalide sans requête supplémentaire', async () => {
    await charger();

    parametres.next(convertToParamMap({ id: 'invalide' }));

    await fixture.whenStable();

    expect(element().textContent).toContain(
      'L’identifiant du produit est invalide.',
    );

    expect(composant.produit()).toBeNull();

    composant.recharger();
    composant.enregistrer();

    httpTesting.expectNone(
      (demande) => demande.url.startsWith(base),
    );
  });

  it('annule les lectures précédentes au changement de route', async () => {
    const ancienProduit = lectureProduit();
    const anciennesCategories = lectureCategories();

    parametres.next(convertToParamMap({ id: autreId }));

    expect(ancienProduit.cancelled).toBe(true);
    expect(anciennesCategories.cancelled).toBe(true);

    lectureProduit(autreId).flush({
      ...produit,
      id: autreId,
      nom: 'Autre produit',
    });

    lectureCategories().flush({
      count: 1,
      next: null,
      previous: null,
      results: [{
        id: categorieId,
        nom: 'Alimentation',
        active: true,
      }],
    });

    await fixture.whenStable();

    expect(composant.formulaire.controls.nom.value).toBe(
      'Autre produit',
    );
  });

  it('affiche un refus de lecture puis permet de recharger', async () => {
    const demandeProduit = lectureProduit();
    const demandeCategories = lectureCategories();

    demandeProduit.flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    expect(demandeCategories.cancelled).toBe(true);

    await fixture.whenStable();

    expect(element().textContent).toContain('Accès refusé.');
    expect(element().querySelector('form')).toBeNull();

    composant.recharger();
    await charger();

    expect(composant.erreurChargement()).toBe('');
    expect(composant.produit()?.id).toBe(id);
  });
  it('préserve les anciennes métadonnées sans les proposer ni les renvoyer', async () => {
    await charger({ quantite_minimale: '3.000', pas_quantite: '2.000' });
    expect(element().querySelector('[formControlName="quantite_minimale"]')).toBeNull();
    expect(element().querySelector('[formControlName="pas_quantite"]')).toBeNull();
    expect(element().querySelector('.regle-quantites')?.textContent).toContain('0,5, puis 1, 2, 3');
    composant.formulaire.controls.nom.setValue('Nom actualisé');
    composant.enregistrer();
    const requete = modification();
    expect(requete.request.body).toEqual({ nom: 'Nom actualisé' });
    requete.flush({ ...produit, nom: 'Nom actualisé', quantite_minimale: '3.000', pas_quantite: '2.000' });
    await fixture.whenStable();
    expect(composant.produit()?.quantite_minimale).toBe('3.000');
    expect(composant.produit()?.pas_quantite).toBe('2.000');
    aucuneModification();
  });

});

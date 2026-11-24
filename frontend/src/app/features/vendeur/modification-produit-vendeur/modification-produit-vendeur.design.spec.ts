import { By } from '@angular/platform-browser';
import { FormControlName } from '@angular/forms';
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

describe('Design de la modification du produit', () => {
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

  it('regroupe chaque contrôle dans le bon bloc sans doublon', async () => {
    await charger();
    const identite = element().querySelector('[data-groupe="identite"]');
    const vente = element().querySelector('[data-groupe="vente"]');
    expect(identite).not.toBeNull();
    expect(vente).not.toBeNull();
    const controles = fixture.debugElement.queryAll(By.directive(FormControlName));
    expect(controles).toHaveLength(7);
    const verifierBloc = (cles: string[], bloc: Element | null): void => {
      for (const cle of cles) {
        const correspondances = controles.filter((controle) =>
          controle.injector.get(FormControlName).name === cle,
        );
        expect(correspondances).toHaveLength(1);
        expect(bloc?.contains(correspondances[0].nativeElement)).toBe(true);
      }
    };
    verifierBloc(['categorie_id', 'reference', 'nom', 'description', 'unite_vente'], identite);
    verifierBloc(['prix', 'seuil_alerte_stock'], vente);
    expect(element().querySelector('[formControlName="quantite_minimale"]')).toBeNull();
    expect(element().querySelector('[formControlName="pas_quantite"]')).toBeNull();
    expect(element().querySelector('.regle-quantites')?.textContent).toContain('0,5, puis 1, 2, 3');
    aucuneModification();
  });

  it('associe chaque champ à son libellé et à son aide', async () => {
    await charger();
    for (const champ of composant.champs) {
      const controle = element().querySelector(`#modification-${champ.cle}`)!;
      expect(element().querySelector(`label[for="modification-${champ.cle}"]`)).not.toBeNull();
      expect(controle.getAttribute('aria-describedby')).toBe(`aide-${champ.cle}`);
      expect(element().querySelector(`#aide-${champ.cle}`)?.textContent).toContain(champ.aide);
    }
  });

  it('conserve les liens vers la liste et la fiche produit', async () => {
    await charger();
    expect(element().querySelector('a[href="/vendeur/produits"]')).not.toBeNull();
    expect(element().querySelector(`a[href="/vendeur/produits/${id}"]`)).not.toBeNull();
    expect(element().textContent).toContain('Stock enregistré');
    expect(element().textContent).toContain('10.000 sac');
  });

  it('signale les erreurs des champs sans envoyer de modification', async () => {
    await charger();
    composant.formulaire.controls.nom.setValue('');
    composant.enregistrer();
    await fixture.whenStable();
    const nom = element().querySelector('#modification-nom')!;
    expect(nom.getAttribute('aria-invalid')).toBe('true');
    expect(nom.getAttribute('aria-describedby')).toContain('erreur-nom');
    expect(element().querySelector('#erreur-nom')?.textContent).toContain('Valeur invalide');
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Vérifiez les champs');
    aucuneModification();
  });

  it('préserve la catégorie inactive dans le sélecteur', async () => {
    await charger({}, false);
    const select = element().querySelector('#modification-categorie') as HTMLSelectElement;
    expect(select.value).toBe(categorieId);
    expect(select.selectedOptions[0].textContent).toContain('catégorie actuelle');
    expect(element().textContent).toContain('La catégorie actuelle est inactive');
    aucuneModification();
  });

  it('conserve le blocage visuel et fonctionnel après une erreur réseau', async () => {
    await charger();
    composant.formulaire.controls.nom.setValue('Nom incertain');
    composant.enregistrer();
    modification().error(new ProgressEvent('error'));
    await fixture.whenStable();
    const bouton = element().querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(bouton.disabled).toBe(true);
    expect(element().textContent).toContain('Aucun nouvel envoi');
    composant.enregistrer();
    aucuneModification();
  });

  it('met à jour le résumé avec la réponse du serveur après enregistrement', async () => {
    await charger();
    composant.formulaire.controls.nom.setValue('Nouveau nom');
    composant.enregistrer();
    const requete = modification();
    expect(requete.request.body).toEqual({ nom: 'Nouveau nom' });
    requete.flush({ ...produit, nom: 'Nouveau nom' });
    await fixture.whenStable();
    expect(element().querySelector('#nom-produit-modifie')?.textContent).toBe('Nouveau nom');
    expect(element().querySelector('[role="status"]')?.textContent).toContain('ont été enregistrées');
    expect(element().querySelector('[formControlName="stock"]')).toBeNull();
    aucuneModification();
  });

  it('garde le résumé et le retour à la fiche sans formulaire sur un produit archivé', async () => {
    await charger({ archive: true });
    expect(element().querySelector('.resume')).not.toBeNull();
    expect(element().querySelector(`a[href="/vendeur/produits/${id}"]`)).not.toBeNull();
    expect(element().querySelector('form')).toBeNull();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Ce produit est archivé');
    aucuneModification();
  });
});

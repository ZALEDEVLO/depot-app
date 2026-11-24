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
import { provideRouter } from '@angular/router';

import { API_BASE_URL } from '../../../core/config/api.config';
import {
  CreationProduitVendeurPage,
} from './creation-produit-vendeur';

describe('Design de la création du produit', () => {
  let fixture: ComponentFixture<CreationProduitVendeurPage>;
  let composant: CreationProduitVendeurPage;
  let httpTesting: HttpTestingController;

  const base = '/api/vendeur/catalogue';
  const categorieId = '11111111-1111-4111-8111-111111111111';
  const produitId = '22222222-2222-4222-8222-222222222222';

  const produit = {
    id: produitId,
    categorie_id: categorieId,
    categorie_nom: 'Alimentation',
    reference: 'RIZ-NEW-001',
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
    await TestBed.configureTestingModule({
      imports: [CreationProduitVendeurPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CreationProduitVendeurPage);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function requeteCategories() {
    return httpTesting.expectOne(
      (demande) => demande.url === `${base}/categories/`,
    );
  }

  async function chargerCategories(
    avecCategorieActive = true,
  ): Promise<void> {
    requeteCategories().flush({
      count: avecCategorieActive ? 2 : 1,
      next: null,
      previous: null,
      results: [
        ...(avecCategorieActive ? [{
          id: categorieId,
          nom: 'Alimentation',
          active: true,
        }] : []),
        {
          id: '33333333-3333-4333-8333-333333333333',
          nom: 'Categorie inactive',
          active: false,
        },
      ],
    });

    await fixture.whenStable();
  }

  function remplir(): void {
    composant.formulaire.setValue({
      categorie_id: categorieId,
      reference: ' RIZ-NEW-001 ',
      nom: ' Sac de riz ',
      description: ' Produit test ',
      prix: '15000,00',
      unite_vente: ' sac ',
      seuil_alerte_stock: '2.000',
      stock_initial: '10.000',
    });
  }

  function creation() {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === `${base}/produits/` &&
        demande.method === 'POST',
    );
  }

  function aucuneCreation(): void {
    httpTesting.expectNone(
      (demande) => demande.method === 'POST',
    );
  }

  it('répartit les huit contrôles réels sans doublon entre les trois blocs', async () => {
    await chargerCategories();
    const controles = fixture.debugElement.queryAll(By.directive(FormControlName));
    expect(controles).toHaveLength(8);
    const groupes: Record<string, string[]> = {
      identite: ['categorie_id', 'reference', 'nom', 'description', 'unite_vente'],
      vente: ['prix', 'seuil_alerte_stock'],
      stock: ['stock_initial'],
    };
    for (const [groupe, cles] of Object.entries(groupes)) {
      const bloc = element().querySelector(`[data-groupe="${groupe}"]`);
      expect(bloc).not.toBeNull();
      for (const cle of cles) {
        const trouves = controles.filter((controle) => controle.injector.get(FormControlName).name === cle);
        expect(trouves).toHaveLength(1);
        expect(bloc?.contains(trouves[0].nativeElement)).toBe(true);
      }
    }
    aucuneCreation();
  });

  it('préserve les valeurs par défaut et les aides associées aux champs', async () => {
    await chargerCategories();
    expect((element().querySelector('#creation-unite') as HTMLInputElement).value).toBe('piece');
    expect(element().querySelector('#creation-minimum')).toBeNull();
    expect(element().querySelector('#creation-pas')).toBeNull();
    expect(element().querySelector('.regle-quantites')?.textContent).toContain('0,5, puis 1, 2, 3');
    expect(element().querySelector('.regle-quantites')?.textContent).toContain('Quantité proposée par défaut : 1.');
    expect((element().querySelector('#creation-stock') as HTMLInputElement).value).toBe('0.000');
    const controles = element().querySelectorAll('input, select, textarea');
    for (const controle of controles) {
      const id = controle.id;
      expect(element().querySelector(`label[for="${id}"]`)).not.toBeNull();
      expect(controle.getAttribute('aria-describedby')).toBe(`aide-${id}`);
      expect(element().querySelector(`#aide-${id}`)).not.toBeNull();
    }
  });

  it('conserve les liens de navigation et explique la création non publiée', async () => {
    await chargerCategories();
    expect(element().querySelector('a[href="/vendeur/produits"]')).not.toBeNull();
    expect(element().querySelector('a[href="/vendeur/categories"]')).not.toBeNull();
    expect(element().textContent).toContain('Le produit sera créé non publié.');
    expect(element().querySelector('input[type="file"]')).toBeNull();
    aucuneCreation();
  });

  it('relie une erreur de saisie au champ et bloque le POST', async () => {
    await chargerCategories();
    remplir();
    composant.formulaire.controls.nom.setValue('');
    composant.enregistrer();
    await fixture.whenStable();
    const controle = element().querySelector('#creation-nom')!;
    expect(controle.getAttribute('aria-invalid')).toBe('true');
    expect(controle.getAttribute('aria-describedby')).toContain('erreur-creation-nom');
    expect(element().querySelector('#erreur-creation-nom')?.textContent).toContain('Valeur invalide');
    aucuneCreation();
  });

  it('désactive la création sans catégorie active', async () => {
    await chargerCategories(false);
    expect((element().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expect(element().querySelector('.avertissement')?.textContent).toContain('Aucune catégorie active disponible');
    expect(element().querySelector('.avertissement a')?.getAttribute('href')).toBe('/vendeur/categories');
    aucuneCreation();
  });

  it('affiche le récapitulatif serveur puis le lien de fiche sans recréer', async () => {
    await chargerCategories();
    remplir();
    composant.enregistrer();
    creation().flush({ ...produit, nom: 'Nom serveur', stock: '7.500' });
    await fixture.whenStable();
    expect(element().querySelector('.resultat')?.textContent).toContain('Nom serveur');
    expect(element().querySelector('.resume')?.textContent).toContain('7.500 sac');
    expect(element().querySelector(`a[href="/vendeur/produits/${produitId}"]`)).not.toBeNull();
    expect(element().querySelector('form')).toBeNull();
    composant.enregistrer();
    aucuneCreation();
  });

  it('garde la saisie et réactive le bouton après un refus de validation', async () => {
    await chargerCategories();
    remplir();
    composant.enregistrer();
    creation().flush({ reference: ['Référence déjà utilisée.'] }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect((element().querySelector('#creation-reference') as HTMLInputElement).value).toBe('RIZ-NEW-001');
    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Référence déjà utilisée.');
    expect((element().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
    aucuneCreation();
  });

  it('désactive le nouvel envoi et propose la vérification de la liste après erreur réseau', async () => {
    await chargerCategories();
    remplir();
    composant.enregistrer();
    creation().error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect((element().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    const lien = Array.from(element().querySelectorAll('a')).find((a) => a.textContent?.includes('Vérifier la liste des produits'));
    expect(lien?.getAttribute('href')).toBe('/vendeur/produits');
    composant.enregistrer();
    aucuneCreation();
  });
});

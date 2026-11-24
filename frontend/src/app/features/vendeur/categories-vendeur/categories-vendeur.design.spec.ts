import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import { API_BASE_URL } from '../../../core/config/api.config';
import {
  CategorieVendeur,
} from '../../../core/catalogue-vendeur/catalogue-vendeur.models';

import { CategoriesVendeur } from './categories-vendeur';

describe('Design de la gestion des catégories', () => {
  let fixture: ComponentFixture<CategoriesVendeur>;
  let composant: CategoriesVendeur;
  let httpTesting: HttpTestingController;

  const url = '/api/vendeur/catalogue/categories/';

  const categorie: CategorieVendeur = {
    id: '11111111-1111-4111-8111-111111111111',
    nom: 'Alimentation',
    description: 'Produits alimentaires',
    image: null,
    active: true,
    ordre_affichage: 1,
    cree_le: '2026-11-13T16:00:00Z',
    modifie_le: '2026-11-13T16:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoriesVendeur],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_BASE_URL,
          useValue: '/api',
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesVendeur);
    composant = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function lecturePage(numero = 1) {
    return httpTesting.expectOne(
      (demande) =>
        demande.url === url &&
        demande.method === 'GET' &&
        demande.params.get('page') === String(numero),
    );
  }

  async function charger(
    numero = 1,
    avecSuite = false,
  ): Promise<void> {
    lecturePage(numero).flush({
      count: avecSuite ? 11 : 1,
      next: avecSuite ? `${url}?page=${numero + 1}` : null,
      previous: numero > 1 ? `${url}?page=${numero - 1}` : null,
      results: [categorie],
    });

    await fixture.whenStable();
  }

  function remplir(): void {
    composant.formulaire.setValue({
      nom: '  Boissons  ',
      description: '  Eau et jus  ',
      ordre_affichage: 2,
    });
  }

  function bouton(libelle: string): HTMLButtonElement {
    const trouve = Array.from(element().querySelectorAll('button')).find((b) => b.textContent?.trim() === libelle);
    expect(trouve).toBeDefined();
    return trouve!;
  }

  it('affiche les cartes, les états et le total renvoyé par le serveur', async () => {
    lecturePage().flush({ count: 11, next: `${url}?page=2`, previous: null, results: [
      categorie, { ...categorie, id: '22222222-2222-4222-8222-222222222222', nom: 'Boissons', active: false },
    ] });
    await fixture.whenStable();
    expect(element().querySelectorAll('.liste-categories article.categorie')).toHaveLength(2);
    expect(element().querySelector('.compteur')?.textContent).toContain('11 catégorie(s)');
    expect(element().querySelector('.etat-categorie.active')?.textContent?.trim()).toBe('Active');
    expect(element().querySelector('.etat-categorie.inactive')?.textContent?.trim()).toBe('Inactive');
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('ouvre et ferme le formulaire depuis les boutons sans écriture', async () => {
    await charger();
    bouton('Ajouter une catégorie').click();
    await fixture.whenStable();
    expect(element().querySelector('#titre-formulaire')?.textContent).toContain('Ajouter une catégorie');
    expect(element().querySelectorAll('form input, form textarea')).toHaveLength(3);
    bouton('Fermer le formulaire').click();
    await fixture.whenStable();
    expect(element().querySelector('form')).toBeNull();
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('ouvre les valeurs de la catégorie à modifier depuis sa carte', async () => {
    await charger();
    bouton('Modifier').click();
    await fixture.whenStable();
    expect(element().querySelector('#titre-formulaire')?.textContent).toContain('Modifier la catégorie');
    expect((element().querySelector('#nom-categorie') as HTMLInputElement).value).toBe('Alimentation');
    expect((element().querySelector('#ordre-categorie') as HTMLInputElement).value).toBe('1');
    expect(bouton('Enregistrer les modifications').disabled).toBe(false);
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('associe les erreurs aux champs et ne soumet pas des données invalides', async () => {
    await charger();
    composant.nouvelleCategorie();
    composant.formulaire.controls.nom.setValue('');
    composant.formulaire.controls.ordre_affichage.setValue(-1);
    composant.enregistrer();
    await fixture.whenStable();
    for (const id of ['nom-categorie', 'ordre-categorie']) {
      const champ = element().querySelector(`#${id}`)!;
      expect(champ.getAttribute('aria-invalid')).toBe('true');
      expect(champ.getAttribute('aria-describedby')).toContain(`erreur-${id}`);
      expect(element().querySelector(`#erreur-${id}`)?.textContent?.trim().length).toBeGreaterThan(0);
    }
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('maintient la confirmation de désactivation dans la bonne carte et permet l’annulation', async () => {
    await charger();
    bouton('Désactiver').click();
    await fixture.whenStable();
    const carte = element().querySelector(`[data-categorie-id="${categorie.id}"]`)!;
    expect(carte.querySelector('.confirmation')?.textContent).toContain('ne seront plus');
    expect(element().querySelectorAll('.confirmation')).toHaveLength(1);
    expect(bouton('Ajouter une catégorie').disabled).toBe(true);
    bouton('Annuler').click();
    await fixture.whenStable();
    expect(element().querySelector('.confirmation')).toBeNull();
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('conserve la pagination côté serveur depuis les boutons', async () => {
    await charger(1, true);
    bouton('Suivante').click();
    await charger(2);
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 2');
    expect(bouton('Précédente').disabled).toBe(false);
    expect(bouton('Suivante').disabled).toBe(true);
    bouton('Précédente').click();
    await charger();
    expect(element().querySelector('.pagination')?.textContent).toContain('Page 1');
  });

  it('garde la saisie et le message après un refus métier', async () => {
    await charger();
    composant.nouvelleCategorie();
    remplir();
    composant.enregistrer();
    httpTesting.expectOne((requete) => requete.url === url && requete.method === 'POST').flush(
      { nom: ['Ce nom existe déjà.'] }, { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    expect(element().querySelector('form [role="alert"]')?.textContent).toContain('Ce nom existe déjà.');
    expect((element().querySelector('#nom-categorie') as HTMLInputElement).value).toBe('Boissons');
    expect(bouton('Créer la catégorie').disabled).toBe(false);
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });

  it('garde le blocage après erreur réseau jusqu’à actualisation réussie', async () => {
    await charger();
    composant.nouvelleCategorie();
    remplir();
    composant.enregistrer();
    httpTesting.expectOne((requete) => requete.url === url && requete.method === 'POST').error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(bouton('Créer la catégorie').disabled).toBe(true);
    expect(element().querySelector('.avertissement')?.textContent).toContain('Aucun nouvel envoi');
    bouton('Actualiser la liste').click();
    await charger();
    expect(element().querySelector('form')).toBeNull();
    expect(bouton('Ajouter une catégorie').disabled).toBe(false);
    httpTesting.expectNone((requete) => requete.method !== 'GET');
  });
  it('affiche la photo de la catégorie à gauche sans requête produit supplémentaire', async () => {
    lecturePage().flush({ count: 1, next: null, previous: null, results: [{ ...categorie, image: '/media/produits/images/riz.jpg' }] });
    await fixture.whenStable();
    const carte = element().querySelector('article.categorie')!;
    expect(carte.children[0].classList.contains('visuel-categorie')).toBe(true);
    const image = carte.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('/media/produits/images/riz.jpg');
    expect(image.getAttribute('alt')).toBe('Illustration de la catégorie Alimentation');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(carte.querySelector('.contenu-categorie h3')?.textContent).toBe('Alimentation');
    httpTesting.expectNone(() => true);
  });
  it('affiche un remplacement neutre quand la catégorie n’a pas de photo', async () => {
    await charger();
    expect(element().querySelector('article.categorie img')).toBeNull();
    expect(element().querySelector('.sans-photo-categorie')?.getAttribute('aria-label')).toContain('Alimentation');
  });
  it('remplace une photo indisponible sans réessayer la même URL en boucle', async () => {
    lecturePage().flush({ count: 1, next: null, previous: null, results: [{ ...categorie, image: '/media/introuvable.jpg' }] });
    await fixture.whenStable();
    element().querySelector('article.categorie img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element().querySelector('article.categorie img')).toBeNull();
    expect(element().querySelector('.sans-photo-categorie')).not.toBeNull();
    expect(composant.imageCategorie({ ...categorie, image: '/media/introuvable.jpg' })).toBeNull();
  });
  it('utilise une image distincte pour chaque catégorie', async () => {
    lecturePage().flush({ count: 2, next: null, previous: null, results: [
      { ...categorie, image: '/media/riz.jpg' },
      { ...categorie, id: 'autre', nom: 'Boissons', image: '/media/jus.jpg' },
    ] });
    await fixture.whenStable();
    expect(Array.from(element().querySelectorAll('article.categorie img')).map(img => img.getAttribute('src'))).toEqual(['/media/riz.jpg', '/media/jus.jpg']);
  });
  it('affiche une nouvelle URL après actualisation même si l’ancienne a échoué', async () => {
    lecturePage().flush({ count: 1, next: null, previous: null, results: [{ ...categorie, image: '/media/ancienne.jpg' }] });
    await fixture.whenStable();
    element().querySelector('article.categorie img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    composant.actualiser();
    lecturePage().flush({ count: 1, next: null, previous: null, results: [{ ...categorie, image: '/media/nouvelle.jpg' }] });
    await fixture.whenStable();
    expect(element().querySelector('article.categorie img')?.getAttribute('src')).toBe('/media/nouvelle.jpg');
  });
  it('conserve les actions et la confirmation à droite de la photo', async () => {
    await charger();
    bouton('Désactiver').click(); await fixture.whenStable();
    expect(element().querySelector('.contenu-categorie .confirmation')).not.toBeNull();
    expect(element().querySelector('.visuel-categorie .confirmation')).toBeNull();
    bouton('Annuler').click(); await fixture.whenStable();
    expect(composant.confirmation()).toBeNull();
  });

});

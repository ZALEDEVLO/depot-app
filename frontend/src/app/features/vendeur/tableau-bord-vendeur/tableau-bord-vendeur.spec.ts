import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { TableauBordVendeur, TableauBordVendeurService } from '../../../core/tableau-bord-vendeur/tableau-bord-vendeur.service';
import { TableauBordVendeurPage } from './tableau-bord-vendeur';

describe('Tableau de bord vendeur', () => {
  let fixture: ComponentFixture<TableauBordVendeurPage>;
  let page: TableauBordVendeurPage;
  let lire: ReturnType<typeof vi.fn>;
  const commandes = Array.from({ length: 5 }, (_, i) => ({ id: `commande-${i}`, numero_commande: `CMD-014${i}`, nom_client: `Client ${i}`, date_commande: `2026-11-${19 + Math.floor(i / 3)}T10:00:00Z`, total: '45000.00' }));
  const donnees: TableauBordVendeur = { nombre_clients: 48, nombre_categories: 12, nombre_produits: 86, nombre_commandes_en_attente: 8, nombre_commandes_traitees: 124, commandes_a_traiter: commandes };
  beforeEach(async () => {
    lire = vi.fn().mockReturnValue(of(donnees));
    await TestBed.configureTestingModule({ imports: [TableauBordVendeurPage], providers: [provideRouter([]), { provide: TableauBordVendeurService, useValue: { lire } }] }).compileComponents();
    fixture = TestBed.createComponent(TableauBordVendeurPage); page = fixture.componentInstance;
    await fixture.whenStable();
  });
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  it('affiche exactement trois cartes de compteurs', () => {
    expect(element().querySelectorAll('.compteurs > article')).toHaveLength(3);
    expect(element().querySelector('.compteur-clients')?.textContent).toContain('48');
    expect(element().querySelector('.compteur-catalogue')?.textContent).toContain('12');
    expect(element().querySelector('.compteur-catalogue')?.textContent).toContain('86');
    expect(element().querySelector('.compteur-commandes')?.textContent).toContain('124');
  });
  it('conserve l’ordre des cinq commandes renvoyées par le serveur', () => {
    expect(element().querySelectorAll('tbody tr')).toHaveLength(5);
    expect(Array.from(element().querySelectorAll('tbody th')).map(e => e.textContent?.trim())).toEqual(commandes.map(c => c.numero_commande));
  });
  it('ouvre chaque commande par sa vraie référence technique', () => {
    expect(element().querySelector('a.voir')?.getAttribute('href')).toBe('/vendeur/commandes/commande-0');
    expect(element().querySelector('a.voir')?.getAttribute('aria-label')).toContain('CMD-0140');
  });
  it('pointe vers la liste filtrée des commandes en attente', () => {
    expect(element().querySelector('footer a')?.getAttribute('href')).toBe('/vendeur/commandes?statut=EN_ATTENTE');
  });
  it('présente les dates et les montants en FCFA', () => {
    expect(element().querySelector('.date')?.textContent).toBe('19/11/2026');
    expect(element().querySelector('tbody td.nombre')?.textContent?.replace(/\s/g, '')).toBe('45000FCFA');
  });
  it('affiche un état vide sans commande inventée', async () => {
    lire.mockReturnValue(of({ ...donnees, nombre_commandes_en_attente: 0, commandes_a_traiter: [] }));
    page.charger(); await fixture.whenStable();
    expect(element().textContent).toContain('Aucune commande en attente.');
    expect(element().querySelector('tbody')).toBeNull();
  });
  it('masque les anciennes données pendant un nouveau chargement et bloque les doublons', async () => {
    const attente = new Subject<TableauBordVendeur>(); lire.mockReturnValue(attente);
    page.charger(); page.charger(); await fixture.whenStable();
    expect(lire).toHaveBeenCalledTimes(2); expect(element().querySelector('.compteurs')).toBeNull();
    expect(element().textContent).toContain('Chargement'); attente.next(donnees); attente.complete();
  });
  it('affiche une erreur réseau et permet de réessayer', async () => {
    lire.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    page.charger(); await fixture.whenStable();
    expect(element().querySelector('[role="alert"]')).not.toBeNull();
    expect(element().querySelector('.compteurs')).toBeNull();
    lire.mockReturnValue(of(donnees)); (element().querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable(); expect(element().querySelector('.compteurs')).not.toBeNull();
  });
  it('signale un accès refusé sans exposer de compteurs', async () => {
    lire.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.charger(); await fixture.whenStable(); expect(element().textContent).toContain('Accès refusé'); expect(page.donnees()).toBeNull();
  });
  it('n’ajoute ni graphique ni formulaire de gestion', () => {
    expect(element().querySelector('canvas, form')).toBeNull();
    expect(element().querySelectorAll('table')).toHaveLength(1);
  });
  it('annule l’abonnement quand la page est détruite', () => {
    const attente = new Subject<TableauBordVendeur>(); lire.mockReturnValue(attente);
    page.charger(); fixture.destroy(); attente.next({ ...donnees, nombre_clients: 999 });
    expect(page.donnees()).toBeNull();
  });
  it('affiche les trois icônes de référence sans dépendre des symboles de la page parente', () => {
    expect(element().querySelectorAll('.icone-carte svg')).toHaveLength(3);
    for (const svg of Array.from(element().querySelectorAll('.icone-carte svg'))) {
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('focusable')).toBe('false');
      expect(svg.querySelector('path')).not.toBeNull();
      expect(svg.querySelector('use')).toBeNull();
    }
    expect(element().querySelector('.compteur-clients svg circle')).not.toBeNull();
    expect(element().querySelector('.compteur-commandes svg rect')).not.toBeNull();
  });

});

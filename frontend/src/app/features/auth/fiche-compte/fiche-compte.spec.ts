import { IdentiteClientService } from '../../../core/auth/identite-client.service';
import { Component } from '@angular/core';
import { ApplicationMobile } from './application-mobile/application-mobile';
@Component({selector: 'app-application-mobile', template: '<section class="application-mobile-test"></section>'})
class ApplicationMobileTest {}
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ProfilCompte, ProfilCompteService } from '../../../core/auth/profil-compte.service';
import { FicheCompte } from './fiche-compte';

describe('FicheCompte client et vendeur', () => {
  let fixture: ComponentFixture<FicheCompte>;
  let page: FicheCompte;
  const profil: ProfilCompte = { id: 'client', nom: 'Client Test', email: 'client@example.com', role: 'CLIENT', telephone: '771234567', adresse: 'Dakar', depot: { nom_depot: 'NAFORE DIAMA' } };
  let api: { lire: ReturnType<typeof vi.fn>; modifier: ReturnType<typeof vi.fn>; renommer: ReturnType<typeof vi.fn>; changerMotDePasse: ReturnType<typeof vi.fn> };
  beforeEach(async () => {
    api = { lire: vi.fn().mockReturnValue(of(profil)), modifier: vi.fn().mockReturnValue(of(profil)), renommer: vi.fn().mockReturnValue(of(profil)), changerMotDePasse: vi.fn().mockReturnValue(of({ detail: 'Reconnectez-vous.', reconnexion_requise: true })) };
    await TestBed.configureTestingModule({ imports: [FicheCompte], providers: [{ provide: ProfilCompteService, useValue: api }, { provide: IdentiteClientService, useValue: { nom: () => 'NAFORE DIAMA', donnees: () => ({ nom_depot: 'NAFORE DIAMA', telephone: '770000001', adresse: 'Marche du depot' }), chargement: () => false, erreur: () => false, charger: vi.fn() } }] }).overrideComponent(FicheCompte, { remove: { imports: [ApplicationMobile] }, add: { imports: [ApplicationMobileTest] } }).compileComponents();
    fixture = TestBed.createComponent(FicheCompte); page = fixture.componentInstance;
    await fixture.whenStable();
  });
  const vendeur: ProfilCompte = { ...profil, id: 'vendeur', role: 'VENDEUR', nom: 'Vendeur Test' };
  function element(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  function motDePasse(): void {
    page.ouvrir('securite'); page.securite.setValue({ mot_de_passe_actuel: 'Actuel!42', nouveau_mot_de_passe: 'Nouveau!83', confirmation_mot_de_passe: 'Nouveau!83' });
  }
  it('affiche les vraies coordonnées et le dépôt sans formulaire en consultation', () => {
    expect(element().textContent).toContain('771234567'); expect(element().textContent).toContain('Dakar'); expect(element().textContent).toContain('NAFORE DIAMA');
    expect(element().querySelector('form')).toBeNull(); expect(element().querySelector('input[type="password"]')).toBeNull();
  });
  it('ne propose pas le renommage au client', () => {
    page.ouvrir('depot'); expect(page.mode()).toBe('lecture');
    page.enregistrerDepot(); expect(api.renommer).not.toHaveBeenCalled();
    expect(element().textContent).not.toContain('Modifier le nom du dépôt');
  });
  it('propose une identité de dépôt séparée au vendeur', async () => {
    page.profil.set(vendeur); await fixture.whenStable();
    expect(element().querySelector('.identite-depot')?.textContent).toContain('Modifier le nom du dépôt');
    expect(element().querySelector('.profil-entete')?.textContent).toContain('Vendeur Test');
  });
  it('préremplit le formulaire avec les valeurs enregistrées', async () => {
    page.ouvrir('profil'); await fixture.whenStable();
    expect(page.formulaire.controls.nom.value).toBe(profil.nom);
    expect((element().querySelector('#profil-telephone') as HTMLInputElement).value).toBe(profil.telephone);
  });
  it('annule sans requête et efface les secrets', () => {
    page.ouvrir('profil'); page.formulaire.controls.nom.setValue('Non enregistré'); page.formulaire.controls.mot_de_passe_actuel.setValue('Secret');
    page.annuler(); expect(page.mode()).toBe('lecture'); expect(page.profil()?.nom).toBe(profil.nom); expect(page.formulaire.controls.mot_de_passe_actuel.value).toBe(''); expect(api.modifier).not.toHaveBeenCalled();
  });
  it('refuse les champs obligatoires vides sans envoi', () => {
    page.ouvrir('profil'); page.formulaire.controls.nom.setValue('   '); page.enregistrerProfil(); expect(api.modifier).not.toHaveBeenCalled(); expect(page.erreur()).not.toBe('');
  });
  it('demande le mot de passe actuel pour changer l’e-mail', () => {
    page.ouvrir('profil'); page.formulaire.controls.email.setValue('nouveau@example.com'); page.enregistrerProfil(); expect(api.modifier).not.toHaveBeenCalled(); expect(page.erreur()).toContain('mot de passe actuel');
  });
  it('affiche les valeurs serveur et le succès après modification', async () => {
    api.modifier.mockReturnValue(of({ ...profil, nom: 'Nom serveur' }));
    page.ouvrir('profil'); page.formulaire.controls.nom.setValue('Nom saisi'); page.enregistrerProfil(); await fixture.whenStable();
    expect(page.mode()).toBe('lecture'); expect(element().textContent).toContain('Nom serveur'); expect(element().querySelector('[role="status"]')?.textContent).toContain('enregistrées'); expect(element().querySelector('form')).toBeNull();
  });
  it('bloque les doubles envois pendant une modification', () => {
    const attente = new Subject<ProfilCompte>(); api.modifier.mockReturnValue(attente);
    page.ouvrir('profil'); page.enregistrerProfil(); page.enregistrerProfil(); page.annuler(); expect(api.modifier).toHaveBeenCalledTimes(1); expect(page.envoi()).toBe(true); attente.next(profil); attente.complete(); expect(page.envoi()).toBe(false);
  });
  it('préserve la saisie après validation refusée et efface le secret', () => {
    api.modifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { email: ['Adresse déjà utilisée.'] } })));
    page.ouvrir('profil'); page.formulaire.controls.nom.setValue('Nom conservé'); page.enregistrerProfil();
    expect(page.formulaire.controls.nom.value).toBe('Nom conservé'); expect(page.mode()).toBe('profil'); expect(page.bloque()).toBe(false); expect(page.erreur()).toContain('déjà utilisée');
  });
  it('interdit un nouvel envoi après un résultat réseau incertain', () => {
    api.modifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    page.ouvrir('profil'); page.enregistrerProfil(); page.enregistrerProfil(); page.annuler(); page.charger();
    expect(page.bloque()).toBe(true); expect(api.modifier).toHaveBeenCalledTimes(1); expect(api.lire).toHaveBeenCalledTimes(1); expect(page.erreur()).toContain('Aucun nouvel envoi');
  });
  it('renomme le dépôt et revient en consultation', () => {
    page.profil.set(vendeur); api.renommer.mockReturnValue(of({ ...vendeur, depot: { nom_depot: 'Nouveau dépôt' } }));
    page.ouvrir('depot'); page.depot.controls.nom_depot.setValue(' Nouveau dépôt '); page.enregistrerDepot();
    expect(api.renommer).toHaveBeenCalledWith('Nouveau dépôt'); expect(page.profil()?.depot.nom_depot).toBe('Nouveau dépôt'); expect(page.mode()).toBe('lecture');
  });
  it('refuse un nom de dépôt vide', () => {
    page.profil.set(vendeur); page.ouvrir('depot'); page.depot.controls.nom_depot.setValue('  '); page.enregistrerDepot(); expect(api.renommer).not.toHaveBeenCalled();
  });
  it('refuse une confirmation de mot de passe différente', () => {
    motDePasse(); page.securite.controls.confirmation_mot_de_passe.setValue('Autre!42'); page.changerMotDePasse(); expect(api.changerMotDePasse).not.toHaveBeenCalled();
  });
  it('annule le changement de mot de passe sans conserver les secrets', () => {
    motDePasse(); page.annuler(); expect(Object.values(page.securite.getRawValue())).toEqual(['', '', '']); expect(api.changerMotDePasse).not.toHaveBeenCalled();
  });
  it('demande le retour à la connexion après changement réussi', () => {
    const sortie = vi.fn(); page.motDePasseChange.subscribe(sortie); motDePasse(); page.changerMotDePasse();
    expect(sortie).toHaveBeenCalledWith('Reconnectez-vous.'); expect(page.profil()).toBeNull(); expect(Object.values(page.securite.getRawValue())).toEqual(['', '', '']);
  });
  it('permet de corriger un mot de passe refusé sans afficher ses valeurs', () => {
    api.changerMotDePasse.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { mot_de_passe_actuel: ['Mot de passe incorrect.'] } })));
    motDePasse(); page.changerMotDePasse(); expect(page.bloque()).toBe(false); expect(page.erreur()).toContain('incorrect'); expect(page.securite.controls.mot_de_passe_actuel.value).toBe('');
  });
  it('affiche une erreur de lecture sans données inventées', async () => {
    api.lire.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.charger(); await fixture.whenStable(); expect(page.profil()).toBeNull(); expect(element().textContent).toContain('Accès refusé'); expect(element().textContent).not.toContain('771234567');
  });
  it('respecte l’ordre profil, dépôt et application mobile dans la maquette client', () => {
    const e = element();
    expect(e.querySelector('#titre-profil')?.textContent?.trim()).toBe('Client Test');
    expect(e.querySelector('.lien-securite')?.nextElementSibling?.tagName.toLowerCase()).toBe('app-application-mobile');
    expect(e.querySelector('.lien-securite')?.textContent).toContain('Changer mon mot de passe');
  });
  it('émet une demande de déconnexion', async () => {
    const sortie = vi.fn(); page.deconnexion.subscribe(sortie);
    (element().querySelector('.deconnexion') as HTMLButtonElement).click(); await fixture.whenStable(); expect(sortie).toHaveBeenCalledTimes(1);
  });
  it('sépare les coordonnées du dépôt de celles du client et utilise l’icône retenue', () => {
    const carte = element().querySelector('.informations-depot')!;
    expect(carte.textContent).toContain('770000001');
    expect(carte.textContent).toContain('Marche du depot');
    expect(carte.textContent).not.toContain('771234567');
    expect(carte.querySelector('img')?.getAttribute('src')).toBe('icons/nafore-diama-logo.png');
    expect(carte.querySelector('form, input, textarea')).toBeNull();
  });
  it('ne présente pas la carte des coordonnées client dans l’espace vendeur', async () => {
    page.profil.set(vendeur); await fixture.whenStable();
    expect(element().querySelector('.informations-depot')).toBeNull();
    expect(element().querySelector('.identite-depot')).not.toBeNull();
  });

});

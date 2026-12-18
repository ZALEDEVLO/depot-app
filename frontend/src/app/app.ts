import { IdentiteClientService } from './core/auth/identite-client.service';
import { DemarrageApplication } from './shared/demarrage-application/demarrage-application';
import { IdentiteDepotService } from './core/auth/identite-depot.service';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationCancellationCode, NavigationEnd, NavigationError, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { ToastService } from './core/notifications/toast.service';
import { MiseAJourAndroid } from './shared/mise-a-jour-android/mise-a-jour-android';

interface LienNavigation {
  readonly chemin: string;
  readonly libelle: string;
  readonly icone: string;
  readonly exact: boolean;
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, DemarrageApplication, MiseAJourAndroid],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: { '(document:keydown.escape)': 'fermerMenu()' },
})
export class App {
  private readonly auth = inject(AuthService);
  readonly toast = inject(ToastService);
  readonly identiteDepot = inject(IdentiteDepotService);
  readonly identiteClient = inject(IdentiteClientService);
  private readonly router = inject(Router);
  readonly demarrageEnCours = signal(!this.router.navigated);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cheminCourant = signal(this.router.url);

  readonly afficherCatalogue = computed(() =>
    this.auth.estConnecte() && this.auth.utilisateur()?.role === 'CLIENT',
  );
  readonly afficherEspaceVendeur = computed(() =>
    this.auth.estConnecte() && this.auth.utilisateur()?.role === 'VENDEUR',
  );
  readonly estConnecte = computed(() => this.auth.estConnecte());
  readonly nomUtilisateur = computed(() => this.auth.utilisateur()?.nom || 'Mon compte');
  readonly initiales = computed(() => {
    const nom = this.auth.utilisateur()?.nom?.trim() || 'Dépôt';
    return nom.split(/\s+/).slice(0, 2).map((mot) => mot.charAt(0)).join('').toUpperCase();
  });
  readonly menuOuvert = signal(false);
  readonly deconnexionEnCours = signal(false);
  readonly messageGlobal = signal('');
  readonly liensVendeur: readonly LienNavigation[] = [
    { chemin: '/vendeur/tableau-de-bord', libelle: 'Tableau de bord', icone: 'dp-grid', exact: true },
    { chemin: '/vendeur/produits', libelle: 'Mes produits', icone: 'dp-box', exact: false },
    { chemin: '/vendeur/categories', libelle: 'Mes catégories', icone: 'dp-grid', exact: false },
    { chemin: '/vendeur/commandes', libelle: 'Commandes reçues', icone: 'dp-list', exact: false },
    { chemin: '/vendeur/clients', libelle: 'Mes clients', icone: 'dp-users', exact: false },
  ];
  readonly liensClient: readonly LienNavigation[] = [
    { chemin: '/catalogue', libelle: 'Accueil', icone: 'dp-home', exact: false },
    { chemin: '/panier', libelle: 'Panier', icone: 'dp-cart', exact: false },
    { chemin: '/commandes', libelle: 'Commandes', icone: 'dp-list', exact: false },
    { chemin: '/connexion', libelle: 'Compte', icone: 'dp-user', exact: true },
  ];
  private readonly inscriptionCreation = computed(() =>
    this.cheminCourant().split(/[?#]/)[0].replace(/\/$/, '') === '/creer-un-compte',
  );
  readonly inscriptionSeule = computed(
    () => this.inscriptionCreation() || /^\/?(mot-de-passe-oublie|reinitialiser-mot-de-passe)(?:[?#/]|$)/.test(this.cheminCourant()),
  );
  readonly connexionSansBarre = computed(() => {
    const chemin = this.cheminCourant().split(/[?#]/)[0].replace(/\/$/, '');
    return !this.estConnecte() && chemin === '/connexion';
  });

  readonly titreClient = computed(() => {
    const chemin = this.cheminCourant().split(/[?#]/)[0];
    if (chemin.startsWith('/commandes/nouvelle')) return 'Vérifier ma commande';
    if (/^\/commandes\/[^/]+/.test(chemin)) return 'Ma commande';
    if (chemin.startsWith('/commandes')) return 'Mes commandes';
    if (chemin.startsWith('/panier')) return 'Mon panier';
    if (chemin.startsWith('/catalogue')) return 'Catalogue';
    return 'Mon compte';
  });
  readonly estSurPageSecondaireClient = computed(() => {
    const chemin = this.cheminCourant().split(/[?#]/)[0];
    return chemin.startsWith('/commandes/nouvelle') || /^\/commandes\/[^/]+/.test(chemin) || /^\/catalogue\/(categories|produits)\//.test(chemin);
  });
  readonly etapeCoordonnees = computed(() => /^\/commandes\/nouvelle\/?$/.test(this.cheminCourant().split(/[?#]/)[0]));

  readonly lienRetourClient = computed(() => {
    const chemin = this.cheminCourant().split(/[?#]/)[0];
    if (chemin.startsWith('/commandes/nouvelle')) return '/panier';
    if (/^\/commandes\/[^/]+/.test(chemin)) return '/commandes';
    return '/catalogue';
  });
  readonly titrePage = computed(() => {
    const chemin = this.cheminCourant().split(/[?#]/)[0];
    if (chemin === '/vendeur/tableau-de-bord' || chemin === '/vendeur/tableau-de-bord/') return 'Tableau de bord';
    if (chemin.startsWith('/vendeur/produits/nouveau')) return 'Ajouter un produit';
    if (/^\/vendeur\/produits\/[^/]+\/modifier/.test(chemin)) return 'Modifier le produit';
    if (chemin.startsWith('/vendeur/produits/')) return 'Fiche produit';
    if (chemin.startsWith('/vendeur/produits')) return 'Mes produits';
    if (chemin.startsWith('/vendeur/categories')) return 'Mes catégories';
    if (chemin.startsWith('/vendeur/commandes/')) return 'Détail de la commande';
    if (chemin.startsWith('/vendeur/commandes')) return 'Commandes reçues';
    if (chemin.startsWith('/vendeur/clients/')) return 'Fiche client';
    if (chemin.startsWith('/vendeur/clients')) return 'Mes clients';
    if (chemin.startsWith('/commandes/nouvelle')) return 'Valider ma commande';
    if (chemin.startsWith('/commandes/')) return 'Suivi de ma commande';
    if (chemin.startsWith('/commandes')) return 'Mes commandes';
    if (chemin.startsWith('/panier')) return 'Mon panier';
    if (chemin.startsWith('/catalogue')) return 'Le catalogue du dépôt';
    return 'Mon compte';
  });

  constructor() {
    effect(() => {
      const compte = this.auth.utilisateur();
      if (compte?.role === 'CLIENT') { untracked(() => this.identiteClient.charger()); }
      if (compte?.role === 'VENDEUR') {
        untracked(() => this.identiteDepot.charger());
      }
    });
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationError || (event instanceof NavigationCancel
        && event.code !== NavigationCancellationCode.Redirect
        && event.code !== NavigationCancellationCode.SupersededByNewNavigation)) {
        this.demarrageEnCours.set(false);
      }
      if (event instanceof NavigationEnd) {
        this.demarrageEnCours.set(false);
        this.identiteClient.charger();
        this.identiteDepot.charger();
        this.cheminCourant.set(event.urlAfterRedirects);
        this.fermerMenu();
      }
    });
  }
  basculerMenu(): void { this.menuOuvert.update((ouvert) => !ouvert); }
  fermerMenu(): void { this.menuOuvert.set(false); }

  deconnecter(): void {
    if (this.deconnexionEnCours() || !this.auth.estConnecte()) return;
    this.deconnexionEnCours.set(true);
    this.messageGlobal.set('');
    this.fermerMenu();
    this.auth.deconnecter().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.deconnexionEnCours.set(false)),
    ).subscribe({
      next: () => { void this.router.navigateByUrl('/connexion'); },
      error: () => {
        this.messageGlobal.set('Vous êtes déconnecté sur cet appareil, mais la déconnexion auprès du serveur n’a pas pu être confirmée.');
        void this.router.navigateByUrl('/connexion');
      },
    });
  }
}

import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from './core/auth/auth.service';

interface LienNavigation {
  readonly chemin: string;
  readonly libelle: string;
  readonly icone: string;
  readonly exact: boolean;
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: { '(document:keydown.escape)': 'fermerMenu()' },
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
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
    { chemin: '/vendeur/produits', libelle: 'Mes produits', icone: 'dp-box', exact: false },
    { chemin: '/vendeur/categories', libelle: 'Mes catégories', icone: 'dp-grid', exact: false },
    { chemin: '/vendeur/commandes', libelle: 'Commandes reçues', icone: 'dp-list', exact: false },
    { chemin: '/vendeur/clients', libelle: 'Mes clients', icone: 'dp-users', exact: false },
  ];
  readonly liensClient: readonly LienNavigation[] = [
    { chemin: '/catalogue', libelle: 'Catalogue', icone: 'dp-grid', exact: false },
    { chemin: '/panier', libelle: 'Panier', icone: 'dp-cart', exact: false },
    { chemin: '/commandes', libelle: 'Commandes', icone: 'dp-list', exact: false },
    { chemin: '/connexion', libelle: 'Compte', icone: 'dp-user', exact: true },
  ];
  readonly inscriptionSeule = computed(() =>
    this.cheminCourant().split(/[?#]/)[0].replace(/\/$/, '') === '/creer-un-compte',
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
    return chemin.startsWith('/commandes/nouvelle') || /^\/commandes\/[^/]+/.test(chemin);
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
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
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

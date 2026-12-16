import { accueilGuard, vendeurGuard } from './core/auth/accueil-vendeur.guard';
import { compteSessionWebGuard } from './core/auth/compte-session-web.guard';
import { Routes } from '@angular/router';
import { sessionWebGuard } from './core/auth/session-web.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [compteSessionWebGuard, accueilGuard],
    loadComponent: () => import('./features/auth/connexion/connexion').then(m => m.Connexion),
  },
  {
    path: 'connexion',
    canActivate: [compteSessionWebGuard],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    loadComponent: () =>
      import('./features/auth/connexion/connexion').then(
        (module) => module.Connexion,
      ),
  },
  {
    path: 'vendeur/tableau-de-bord',
    canActivate: [sessionWebGuard, vendeurGuard],
    loadComponent: () => import('./features/vendeur/tableau-bord-vendeur/tableau-bord-vendeur').then(m => m.TableauBordVendeurPage),
  },
  {
    path: 'catalogue',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import('./features/catalogue/catalogue').then(
        (module) => module.Catalogue,
      ),
  },
  {
    path: 'catalogue/categories/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import('./features/catalogue/categorie/categorie-catalogue').then(
        (module) => module.CategorieCatalogue,
      ),
  },
  {
    path: 'catalogue/produits/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import('./features/catalogue/detail-produit/detail-produit').then(
        (module) => module.DetailProduit,
      ),
  },
  {
    path: 'panier',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import('./features/panier/panier').then(
        (module) => module.Panier,
      ),
  },
  {
    path: 'commandes/nouvelle',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/commandes/creation-commande/creation-commande'
        ).then(
        (module) => module.CreationCommandePage,
      ),
  },
  {
    path: 'commandes/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/commandes/detail-commande/detail-commande'
        ).then(
        (module) => module.DetailCommande,
      ),
  },
  {
    path: 'commandes',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/commandes/mes-commandes/mes-commandes'
        ).then(
        (module) => module.MesCommandes,
      ),
  },
  {
    path: 'vendeur/commandes/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/detail-commande-vendeur/detail-commande-vendeur'
        ).then(
        (module) => module.DetailCommandeVendeur,
      ),
  },
  {
    path: 'vendeur/commandes',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/commandes-recues/commandes-recues'
        ).then(
        (module) => module.CommandesRecues,
      ),
  },
  {
    path: 'creer-un-compte',
    loadComponent: () => import('./features/auth/invitation-client/invitation-client').then(m => m.InvitationClientPage),
  },
  {
    path: 'vendeur/clients/inviter',
    canActivate: [sessionWebGuard],
    data: { vendeur: true },
    loadComponent: () => import('./features/auth/invitation-client/invitation-client').then(m => m.InvitationClientPage),
  },
  {
    path: 'vendeur/clients/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/detail-client-vendeur/detail-client-vendeur'
        ).then(
        (module) => module.DetailClientVendeur,
      ),
  },
  {
    path: 'vendeur/clients',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/clients-vendeur/clients-vendeur'
        ).then(
        (module) => module.ClientsVendeur,
      ),
  },
  {
    path: 'vendeur/produits/nouveau',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/creation-produit-vendeur/creation-produit-vendeur'
        ).then(
        (module) => module.CreationProduitVendeurPage,
      ),
  },
  {
    path: 'vendeur/produits/:id/modifier',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/modification-produit-vendeur/modification-produit-vendeur'
        ).then(
        (module) => module.ModificationProduitVendeurPage,
      ),
  },
  {
    path: 'vendeur/produits/:id',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/detail-produit-vendeur/detail-produit-vendeur'
        ).then(
        (module) => module.DetailProduitVendeur,
      ),
  },
  {
    path: 'vendeur/produits',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/produits-vendeur/produits-vendeur'
        ).then(
        (module) => module.ProduitsVendeur,
      ),
  },
  {
    path: 'vendeur/categories',
    canActivate: [sessionWebGuard],
    loadComponent: () =>
      import(
        './features/vendeur/categories-vendeur/categories-vendeur'
        ).then(
        (module) => module.CategoriesVendeur,
      ),
  },
  {
    path: 'mot-de-passe-oublie',
    loadComponent: () =>
      import('./features/auth/mot-de-passe-oublie/mot-de-passe-oublie').then(
        (module) => module.MotDePasseOublie,
      ),
  },
  {
    path: 'reinitialiser-mot-de-passe',
    loadComponent: () =>
      import('./features/auth/reinitialiser-mot-de-passe/reinitialiser-mot-de-passe').then(
        (module) => module.ReinitialiserMotDePasse,
      ),
  },
  {
    path: '**',
    redirectTo: 'connexion',
  },
];

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { RoleUtilisateur } from './auth.models';

export const accueilGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return inject(Router).createUrlTree([
    auth.estConnecte() && auth.utilisateur()?.role === 'VENDEUR'
      ? '/vendeur/tableau-de-bord' : '/connexion',
  ]);
};

export const vendeurGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.estConnecte() && auth.utilisateur()?.role === 'VENDEUR'
    ? true : router.createUrlTree(['/connexion']);
};

export function destinationApresConnexion(role: RoleUtilisateur | undefined, retour: string | null): string | null {
  if (retour === '/connexion') { return retour; }
  if (role === 'VENDEUR') {
    if (retour && /^\/vendeur\/(tableau-de-bord|produits|commandes|clients|categories)(?=[/?#]|$)/.test(retour)) { return retour; }
    return '/vendeur/tableau-de-bord';
  }
  if (role === 'CLIENT' && retour && /^\/(catalogue|panier|commandes)(?=[/?#]|$)/.test(retour)) { return retour; }
  return null;
}

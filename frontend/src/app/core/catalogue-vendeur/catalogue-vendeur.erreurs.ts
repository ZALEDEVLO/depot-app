import { HttpErrorResponse } from '@angular/common/http';

export function messageErreurCatalogueVendeur(
  erreur: unknown,
): string {
  if (erreur instanceof HttpErrorResponse) {
    if (erreur.status === 401 || erreur.status === 403) {
      return (
        'Accès refusé. Vérifiez votre connexion ' +
        'avec le vendeur actif du dépôt.'
      );
    }

    if (erreur.status === 404) {
      return 'La ressource demandée est introuvable ou inaccessible.';
    }

    if (erreur.status === 400) {
      return 'Les paramètres de consultation ont été refusés.';
    }

    if (erreur.status === 0) {
      return 'Impossible de joindre le serveur. Réessayez.';
    }
  }

  return 'Le chargement a échoué. Veuillez réessayer.';
}

import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { catchError, map, of, timeout } from 'rxjs';

import { AuthService } from './auth.service';

export const sessionWebGuard: CanActivateFn = (_route, etat) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.estConnecte()) {
    return true;
  }

  if (Capacitor.isNativePlatform()) {
    return router.createUrlTree(['/connexion'], {
      queryParams: {
        retour: etat.url,
        session: 'absente',
      },
    });
  }

  return auth.restaurerSessionWeb().pipe(
    timeout(10000),
    map(() => true),
    catchError((erreur: unknown) => {
      const absente =
        erreur instanceof HttpErrorResponse &&
        erreur.status === 401 &&
        erreur.error?.code === 'session_absente_ou_invalide';

      return of(
        router.createUrlTree(['/connexion'], {
          queryParams: {
            retour: etat.url,
            session: absente ? 'absente' : 'indisponible',
          },
        }),
      );
    }),
  );
};

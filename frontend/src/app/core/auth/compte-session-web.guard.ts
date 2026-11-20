import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { catchError, map, of, timeout } from 'rxjs';

import { AuthService } from './auth.service';

export const compteSessionWebGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (Capacitor.isNativePlatform()) {
    return true;
  }

  if (auth.estConnecte() || route.queryParamMap.has('session')) {
    return true;
  }

  return auth.restaurerSessionWeb().pipe(
    timeout(10000),
    map(() => true),
    catchError((erreur: unknown) => {
      if (
        erreur instanceof HttpErrorResponse &&
        erreur.status === 401 &&
        erreur.error?.code === 'session_absente_ou_invalide'
      ) {
        return of(true);
      }

      return of(
        router.createUrlTree(['/connexion'], {
          queryParams: {
            retour: '/connexion',
            session: 'indisponible',
          },
        }),
      );
    }),
  );
};

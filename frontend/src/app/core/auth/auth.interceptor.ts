import { ECRITURE_COMPTE } from './compte-requete.context';
import { DOCUMENT } from '@angular/common';
import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';

import {
  catchError,
  switchMap,
  throwError,
} from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth.service';

function estErreurDeJeton(erreur: unknown): boolean {
  if (!(erreur instanceof HttpErrorResponse)) {
    return false;
  }

  if (erreur.status === 401) {
    return true;
  }

  if (erreur.status !== 403) {
    return false;
  }

  const corps: unknown = erreur.error;

  return (
    typeof corps === 'object' &&
    corps !== null &&
    'code' in corps &&
    corps.code === 'token_not_valid'
  );
}

export const authInterceptor: HttpInterceptorFn = (
  requete,
  next,
) => {
  const document = inject(DOCUMENT);
  const baseApi = inject(API_BASE_URL);

  let urlApi: URL;
  let urlRequete: URL;

  try {
    urlApi = new URL(baseApi, document.baseURI);
    urlRequete = new URL(requete.url, document.baseURI);
  } catch {
    return next(requete);
  }

  const cheminApi = urlApi.pathname.replace(/\/+$/, '');

  const appartientApi =
    urlRequete.origin === urlApi.origin &&
    (
      urlRequete.pathname === cheminApi ||
      urlRequete.pathname.startsWith(`${cheminApi}/`)
    );

  if (!appartientApi) {
    return next(requete);
  }

  const cheminRequete =
    urlRequete.pathname.replace(/\/+$/, '');

  const routesExclues = new Set([
    `${cheminApi}/comptes/mobile/connexion`,
    `${cheminApi}/comptes/mobile/renouvellement`,
    `${cheminApi}/comptes/mobile/deconnexion`,
    `${cheminApi}/comptes/session-web`,
    `${cheminApi}/comptes/session-web/restaurer`,
    `${cheminApi}/comptes/session-web/deconnexion`,
  ]);

  if (routesExclues.has(cheminRequete)) {
    return next(requete);
  }

  const auth = inject(AuthService);
  const access = auth.obtenirJetonAcces();

  console.info(
    '[DIAGNOSTIC AUTH]',
    'chemin=' + urlRequete.pathname,
    'jetonPresent=' + (access !== null),
    'role=' + (auth.utilisateur()?.role ?? 'AUCUN'),
  );

  if (access === null) {
    return next(requete);
  }

  const version = auth.obtenirVersionSession();

  const authentifiee = requete.clone({
    setHeaders: {
      Authorization: `Bearer ${access}`,
    },
  });

  if (requete.context.get(ECRITURE_COMPTE)) {
    return next(authentifiee);
  }

  return next(authentifiee).pipe(
    catchError((erreur: unknown) => {
      if (
        !estErreurDeJeton(erreur) ||
        auth.obtenirVersionSession() !== version
      ) {
        return throwError(() => erreur);
      }

      const accessActuel = auth.obtenirJetonAcces();

      if (accessActuel === null) {
        return throwError(() => erreur);
      }

      if (accessActuel !== access) {
        return next(
          requete.clone({
            setHeaders: {
              Authorization: `Bearer ${accessActuel}`,
            },
          }),
        );
      }

      return auth.renouvelerAcces().pipe(
        switchMap((nouvelAcces) => {
          if (auth.obtenirVersionSession() !== version) {
            return throwError(
              () => new Error(
                'La session a changé pendant la requête.',
              ),
            );
          }

          return next(
            requete.clone({
              setHeaders: {
                Authorization: `Bearer ${nouvelAcces}`,
              },
            }),
          );
        }),
      );
    }),
  );
};

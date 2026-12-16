import { destinationApresConnexion } from '../../../core/auth/accueil-vendeur.guard';
import { FicheCompte } from '../fiche-compte/fiche-compte';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Observable, finalize } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { INDICATIFS } from '../../../core/auth/indicatifs';

@Component({
  selector: 'app-connexion',
  imports: [ReactiveFormsModule, FicheCompte],
  templateUrl: './connexion.html',
  styleUrls: ['./connexion.scss', '../auth-design.scss'],
})
export class Connexion {
  private readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });

  get motifSession(): string | null {
    return this.route?.snapshot.queryParamMap.get('session') ?? null;
  }

  reessayerSession(): void {
    const cible = this.route?.snapshot.queryParamMap.get('retour');

    if (
      !cible ||
      !this.router ||
      (
        cible !== '/connexion' &&
        !/^\/(catalogue|panier|commandes|vendeur\/(tableau-de-bord|produits|commandes|clients|categories))(?=[/?#]|$)/.test(cible)
      )
    ) {
      return;
    }

    void this.router.navigateByUrl(cible, { replaceUrl: true });
  }

  readonly utilisateur = this.auth.utilisateur;

  readonly enCours = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');

  readonly indicatifs = INDICATIFS;
  readonly mdpVisible = signal(false);
  readonly mode = signal<'email' | 'telephone'>(Connexion.modeInitial());

  readonly formulaire = this.formBuilder.nonNullable.group({
    indicatif: '224',
    telephone: '',
    email: [
      '',
      [
        Validators.required,
        Validators.email,
        Validators.maxLength(254),
      ],
    ],
    mot_de_passe: [
      '',
      [
        Validators.required,
        Validators.maxLength(1024),
      ],
    ],
  });

  constructor() {
    this.appliquerValidateurs(this.mode());
  }

  private static modeInitial(): 'email' | 'telephone' {
    try {
      return localStorage.getItem('mode-connexion') === 'email' ? 'email' : 'telephone';
    } catch {
      return 'telephone';
    }
  }

  choisirMode(mode: 'email' | 'telephone'): void {
    if (this.enCours()) {
      return;
    }

    this.mode.set(mode);
    this.erreur.set('');
    this.appliquerValidateurs(mode);

    try {
      localStorage.setItem('mode-connexion', mode);
    } catch {
      // stockage indisponible : le choix n'est pas conserve
    }
  }

  private appliquerValidateurs(mode: 'email' | 'telephone'): void {
    const champs = this.formulaire.controls;

    if (mode === 'telephone') {
      champs.email.clearValidators();
      champs.telephone.setValidators([Validators.required, Validators.maxLength(30)]);
    } else {
      champs.email.setValidators([Validators.required, Validators.email, Validators.maxLength(254)]);
      champs.telephone.clearValidators();
    }

    champs.email.updateValueAndValidity();
    champs.telephone.updateValueAndValidity();
  }

  private numeroComplet(): string {
    const { indicatif, telephone } = this.formulaire.getRawValue();
    const saisie = telephone.trim();

    if (saisie.startsWith('+') || saisie.startsWith('00')) {
      return saisie;
    }

    const national = /^0\d{8,}/.test(saisie) ? saisie.slice(1) : saisie;

    return `+${indicatif}${national}`;
  }

  basculerMdp(): void {
    this.mdpVisible.update((valeur) => !valeur);
  }

  apresChangementMotDePasse(message: string): void {
    this.formulaire.controls.mot_de_passe.reset('');
    this.erreur.set('');
    this.information.set(message);
  }

  connecter(): void {
    if (this.enCours()) {
      return;
    }

    this.erreur.set('');
    this.information.set('');

    const email = this.formulaire.controls.email.value.trim();

    this.formulaire.controls.email.setValue(email);

    if (this.formulaire.invalid) {
      this.formulaire.markAllAsTouched();
      return;
    }

    this.enCours.set(true);

    const valeurs = this.formulaire.getRawValue();

    const identifiants = {
      email: this.mode() === 'telephone' ? this.numeroComplet() : valeurs.email,
      mot_de_passe: valeurs.mot_de_passe,
    };

    const connexion$: Observable<unknown> = Capacitor.isNativePlatform()
      ? this.auth.connecter(identifiants)
      : this.auth.connecterWeb(identifiants);

    connexion$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.enCours.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.formulaire.controls.mot_de_passe.reset('');
          this.information.set('Connexion réussie.');
          const cible = destinationApresConnexion(this.auth.utilisateur()?.role, this.route?.snapshot.queryParamMap.get('retour') ?? null);
          if (cible && this.router) { void this.router.navigateByUrl(cible, { replaceUrl: true }); }
        },
        error: (erreur: unknown) => {
          this.erreur.set(
            this.messageErreurConnexion(erreur),
          );
        },
      });
  }

  deconnecter(): void {
    if (this.enCours()) {
      return;
    }

    this.erreur.set('');
    this.information.set('');
    this.enCours.set(true);

    this.formulaire.controls.mot_de_passe.reset('');

    this.auth
      .deconnecter()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.enCours.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.information.set('Vous êtes déconnecté.');
        },
        error: () => {
          this.erreur.set(
            'Vous êtes déconnecté sur cet appareil, ' +
            'mais la déconnexion auprès du serveur ' +
            'n’a pas pu être confirmée.',
          );
        },
      });
  }

  private messageErreurConnexion(erreur: unknown): string {
    if (!(erreur instanceof HttpErrorResponse)) {
      return 'Une erreur inattendue est survenue. Réessayez.';
    }

    if (erreur.status === 0) {
      return (
        'Impossible de joindre le serveur. ' +
        'Vérifiez votre connexion et réessayez.'
      );
    }

    if (erreur.status === 401) {
      return 'Identifiant ou mot de passe incorrect.';
    }

    if (erreur.status === 429) {
      return (
        'Trop de tentatives. ' +
        'Veuillez patienter avant de réessayer.'
      );
    }

    if (erreur.status === 400) {
      return 'Vérifiez les informations saisies.';
    }

    return (
      'La connexion est indisponible pour le moment. ' +
      'Réessayez plus tard.'
    );
  }
}

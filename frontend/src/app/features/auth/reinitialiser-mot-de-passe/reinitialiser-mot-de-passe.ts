import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api.config';

@Component({
  selector: 'app-reinitialiser-mot-de-passe',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="ecran-auth carte-auth" aria-labelledby="titre-reinit">
      <a class="retour" routerLink="/connexion" aria-label="Retour à la connexion"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg></a>
      <h2 id="titre-reinit">Nouveau mot de passe</h2>
      @if (termine()) {
        <div class="bandeau-succes" role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" /></svg>
          <p>{{ information() }}</p>
        </div>
        <a class="lien-retour" routerLink="/connexion">Se connecter</a>
      } @else if (!lienPresent) {
        <p class="message erreur" role="alert">Ce lien est invalide. Demandez un nouveau lien de réinitialisation.</p>
        <a class="lien-retour" routerLink="/mot-de-passe-oublie">Demander un nouveau lien</a>
      } @else {
        <p class="introduction">Choisissez un nouveau mot de passe pour votre compte.</p>
        @if (erreur()) {
          <p class="message erreur" role="alert">{{ erreur() }}</p>
        }
        <form [formGroup]="formulaire" (ngSubmit)="valider()" novalidate>
          <label class="visuellement-masque" for="nouveau">Nouveau mot de passe</label>
          <div class="champ-icone">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM9 8V6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9z" /></svg>
            <input id="nouveau" [type]="mdpVisible() ? 'text' : 'password'" formControlName="nouveau_mot_de_passe" autocomplete="new-password" maxlength="1024" placeholder="Nouveau mot de passe" />
            <button type="button" class="oeil" (click)="basculerMdp()" [attr.aria-pressed]="mdpVisible()" [attr.aria-label]="mdpVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">@if (mdpVisible()) { <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" /></svg> } @else { <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" /></svg> }</button>
          </div>
          <label class="visuellement-masque" for="confirmation">Confirmer le mot de passe</label>
          <div class="champ-icone">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM9 8V6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9z" /></svg>
            <input id="confirmation" [type]="confirmationVisible() ? 'text' : 'password'" formControlName="confirmation_mot_de_passe" autocomplete="new-password" maxlength="1024" placeholder="Confirmer le mot de passe" />
            <button type="button" class="oeil" (click)="basculerConfirmation()" [attr.aria-pressed]="confirmationVisible()" [attr.aria-label]="confirmationVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">@if (confirmationVisible()) { <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" /></svg> } @else { <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" /></svg> }</button>
          </div>
          <button type="submit" [disabled]="enCours()">
            @if (enCours()) { Enregistrement… } @else { Enregistrer le mot de passe }
          </button>
        </form>
        <a class="lien-retour" routerLink="/connexion">Retour à la connexion</a>
      }
    </section>
  `,
  styleUrl: '../auth-design.scss',
})
export class ReinitialiserMotDePasse {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes`;

  private readonly uid = this.route.snapshot.queryParamMap.get('uid') ?? '';
  private readonly jeton = this.route.snapshot.queryParamMap.get('token') ?? '';

  readonly lienPresent = this.uid !== '' && this.jeton !== '';
  readonly enCours = signal(false);
  readonly termine = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly mdpVisible = signal(false);
  readonly confirmationVisible = signal(false);
  readonly formulaire = this.fb.group({
    nouveau_mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
    confirmation_mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
  });

  basculerMdp(): void {
    this.mdpVisible.update((valeur) => !valeur);
  }

  basculerConfirmation(): void {
    this.confirmationVisible.update((valeur) => !valeur);
  }

  valider(): void {
    if (this.enCours() || !this.lienPresent) return;
    this.erreur.set('');
    if (this.formulaire.invalid) {
      this.erreur.set('Saisissez le nouveau mot de passe et sa confirmation.');
      return;
    }
    const valeurs = this.formulaire.getRawValue();
    if (valeurs.nouveau_mot_de_passe !== valeurs.confirmation_mot_de_passe) {
      this.erreur.set('Les mots de passe ne correspondent pas.');
      return;
    }
    this.enCours.set(true);
    this.http
      .post<{ detail: string }>(`${this.api}/mot-de-passe/reinitialiser/`, {
        uid: this.uid,
        token: this.jeton,
        ...valeurs,
      })
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.enCours.set(false)))
      .subscribe({
        next: (reponse) => {
          this.formulaire.reset();
          this.information.set(reponse.detail);
          this.termine.set(true);
        },
        error: (erreur: unknown) => this.erreur.set(this.messageErreur(erreur)),
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) return 'Impossible de joindre le serveur.';
      if (erreur.status === 429) return 'Trop de tentatives. Veuillez patienter avant de réessayer.';
      if (erreur.status === 400) {
        const corps = erreur.error;
        const messages = ['lien', 'nouveau_mot_de_passe', 'confirmation_mot_de_passe', 'uid', 'token', 'non_field_errors']
          .flatMap((cle) => [corps?.[cle]].flat())
          .filter((valeur): valeur is string => typeof valeur === 'string');
        return messages.join(' ') || 'Vérifiez les informations saisies.';
      }
    }
    return 'Le service est indisponible pour le moment. Réessayez plus tard.';
  }
}

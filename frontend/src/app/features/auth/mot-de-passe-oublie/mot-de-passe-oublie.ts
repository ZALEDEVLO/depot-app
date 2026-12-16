import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api.config';

@Component({
  selector: 'app-mot-de-passe-oublie',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="ecran-auth carte-auth" aria-labelledby="titre-oubli">
      <a class="retour" routerLink="/connexion" aria-label="Retour à la connexion"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg></a>
      <h2 id="titre-oubli">Mot de passe oublié</h2>
      <p class="introduction">
        Saisissez votre e-mail ou votre numéro de téléphone. Le lien de réinitialisation est envoyé à l’adresse e-mail du compte.
      </p>
      @if (erreur()) {
        <p class="message erreur" role="alert">{{ erreur() }}</p>
      }
      <form [formGroup]="formulaire" (ngSubmit)="envoyer()" novalidate>
        <label class="visuellement-masque" for="identifiant">E-mail ou téléphone</label>
        <div class="champ-icone">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" /></svg>
          <input
            id="identifiant"
            type="text"
            formControlName="identifiant"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            placeholder="E-mail ou numéro de téléphone"
          />
        </div>
        <button type="submit" [disabled]="enCours()">
          @if (enCours()) { Envoi en cours… } @else if (envoye()) { Renvoyer le lien } @else { Envoyer le lien }
        </button>
      </form>
      @if (envoye()) {
        <div class="bandeau-succes" role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" /></svg>
          <p>{{ information() }}</p>
        </div>
      }
      <a class="lien-retour" routerLink="/connexion">Retour à la connexion</a>
    </section>
  `,
  styleUrl: '../auth-design.scss',
})
export class MotDePasseOublie {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes`;

  readonly enCours = signal(false);
  readonly envoye = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly formulaire = this.fb.group({
    identifiant: ['', [Validators.required, Validators.maxLength(254)]],
  });

  envoyer(): void {
    if (this.enCours()) return;
    const champ = this.formulaire.controls.identifiant;
    champ.setValue(champ.value.trim());
    this.erreur.set('');
    if (this.formulaire.invalid) {
      this.erreur.set('Saisissez votre e-mail ou votre numéro de téléphone.');
      return;
    }
    this.enCours.set(true);
    this.http
      .post<{ detail: string }>(`${this.api}/mot-de-passe/oublie/`, { identifiant: champ.value })
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.enCours.set(false)))
      .subscribe({
        next: (reponse) => {
          this.information.set(reponse.detail);
          this.envoye.set(true);
        },
        error: (erreur: unknown) => this.erreur.set(this.messageErreur(erreur)),
      });
  }

  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) return 'Impossible de joindre le serveur.';
      if (erreur.status === 429) return 'Trop de demandes. Veuillez patienter avant de réessayer.';
      if (erreur.status === 400) return 'Vérifiez les informations saisies.';
    }
    return 'Le service est indisponible pour le moment. Réessayez plus tard.';
  }
}

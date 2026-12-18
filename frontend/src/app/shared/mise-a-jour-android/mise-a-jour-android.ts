import { Component, DestroyRef, Injector, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { finalize, timeout } from 'rxjs';
import { ApplicationAndroidService } from '../../core/auth/application-android.service';
import { AuthService } from '../../core/auth/auth.service';
import { versionPlusRecente } from './mise-a-jour-android.version';

@Component({
  selector: 'app-mise-a-jour-android',
  template: `
    @if (nouvelle() && !masquee()) {
      <div class="mise-a-jour" role="status">
        <p class="texte"><strong>Nouvelle version {{ nouvelle() }} disponible.</strong> Mettez à jour pour profiter des dernières améliorations.</p>
        @if (erreur()) { <p class="erreur" role="alert">{{ erreur() }}</p> }
        <div class="actions">
          <button type="button" class="principal" [disabled]="ouverture()" (click)="mettreAJour()">{{ ouverture() ? 'Préparation…' : 'Mettre à jour' }}</button>
          <button type="button" class="secondaire" (click)="masquer()">Plus tard</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host{display:block}
    .mise-a-jour{margin:0 0 .9rem;padding:.85rem 1rem;border:1px solid #b7d6c4;border-radius:.9rem;background:#e8f4ec;color:#17392d}
    .texte{margin:0 0 .6rem;font-size:.9rem;line-height:1.4}
    .erreur{margin:0 0 .6rem;color:#8a1a1a;font-size:.85rem}
    .actions{display:flex;flex-wrap:wrap;gap:.5rem}
    button{min-height:2.5rem;padding:.4rem 1rem;border-radius:999px;font-size:.9rem;font-weight:700;cursor:pointer}
    .principal{border:0;background:var(--mobile-primary,#145e48);color:#fff}
    .principal:disabled{opacity:.6;cursor:default}
    .secondaire{border:1px solid #9fc4ae;background:#fff;color:#17392d}
    button:focus-visible{outline:3px solid #1675c5;outline-offset:3px}
  `,
})
export class MiseAJourAndroid {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private verifie = false;

  readonly natif = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  readonly nouvelle = signal('');
  readonly masquee = signal(false);
  readonly ouverture = signal(false);
  readonly erreur = signal('');

  constructor() {
    if (!this.natif) return;
    const auth = this.injector.get(AuthService);
    effect(() => {
      const client = auth.estConnecte() && auth.utilisateur()?.role === 'CLIENT';
      untracked(() => {
        if (client) { void this.verifier(); } else { this.verifie = false; this.nouvelle.set(''); }
      });
    });
  }

  masquer(): void { this.masquee.set(true); }

  mettreAJour(): void {
    if (!this.natif || this.ouverture()) return;
    this.ouverture.set(true);
    this.erreur.set('');
    this.injector.get(ApplicationAndroidService).lienTelechargement().pipe(
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.ouverture.set(false)),
    ).subscribe({
      next: (lien) => {
        if (!/^https:\/\//i.test(lien.url)) { this.erreur.set('Le lien de téléchargement reçu est invalide.'); return; }
        Browser.open({ url: lien.url }).catch(() => this.erreur.set('Impossible d’ouvrir le téléchargement.'));
      },
      error: () => this.erreur.set('Le téléchargement n’est pas disponible pour le moment. Réessayez plus tard.'),
    });
  }

  private async verifier(): Promise<void> {
    if (this.verifie) return;
    this.verifie = true;
    try {
      const installee = (await CapacitorApp.getInfo()).version;
      this.injector.get(ApplicationAndroidService).consulter().pipe(
        timeout(10000),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe({
        next: (disponible) => {
          if (disponible.disponible && disponible.version && versionPlusRecente(disponible.version, installee)) {
            this.nouvelle.set(disponible.version);
          }
        },
        error: () => { this.verifie = false; },
      });
    } catch {
      this.verifie = false;
    }
  }
}

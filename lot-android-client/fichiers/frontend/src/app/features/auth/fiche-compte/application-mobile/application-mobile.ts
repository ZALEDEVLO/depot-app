import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Capacitor } from '@capacitor/core';
import { finalize, timeout } from 'rxjs';
import { ApplicationAndroidService, VersionAndroid } from '../../../../core/auth/application-android.service';

@Component({ selector: 'app-application-mobile', templateUrl: './application-mobile.html', styleUrl: './application-mobile.scss' })
export class ApplicationMobile {
  readonly navigateur = !Capacitor.isNativePlatform();
  private readonly api = inject(ApplicationAndroidService);
  private readonly destroyRef = inject(DestroyRef);
  readonly version = signal<VersionAndroid | null>(null);
  readonly chargement = signal(false);
  readonly telechargement = signal(false);
  readonly erreur = signal('');
  constructor() { if (this.navigateur) { this.charger(); } }
  charger(): void {
    if (!this.navigateur || this.chargement()) { return; }
    this.chargement.set(true); this.erreur.set(''); this.version.set(null);
    this.api.consulter().pipe(timeout(10000), takeUntilDestroyed(this.destroyRef), finalize(() => this.chargement.set(false))).subscribe({ next: v => this.version.set(v), error: () => this.erreur.set('Impossible de vérifier la disponibilité de l’application.') });
  }
  taille(): string { const octets = this.version()?.taille_octets; return octets ? `${(octets / 1048576).toFixed(1).replace('.', ',')} Mo` : ''; }
  telecharger(): void {
    if (!this.navigateur || !this.version()?.disponible || this.telechargement()) { return; }
    this.telechargement.set(true); this.erreur.set('');
    this.api.telecharger().pipe(timeout(180000), takeUntilDestroyed(this.destroyRef), finalize(() => this.telechargement.set(false))).subscribe({
      next: blob => {
        if (!blob.size) { this.erreur.set('Le fichier téléchargé est vide. Réessayez plus tard.'); return; }
        const url = URL.createObjectURL(blob); const lien = document.createElement('a');
        lien.href = url; lien.download = 'nafore-diama-android.apk'; document.body.appendChild(lien); lien.click(); lien.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }, error: () => this.erreur.set('Le téléchargement a échoué. Vérifiez votre connexion puis réessayez.'),
    });
  }
}

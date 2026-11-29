import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Capacitor } from '@capacitor/core';
import { finalize, timeout } from 'rxjs';
import { ApplicationDesktopService, VersionDesktop } from '../../../../core/auth/application-desktop.service';

@Component({
  selector: 'app-application-desktop',
  templateUrl: './application-desktop.html',
  styleUrl: './application-desktop.scss',
})
export class ApplicationDesktop {
  readonly natif = Capacitor.isNativePlatform();
  readonly dansDesktop = typeof navigator !== 'undefined' && /\bElectron\//i.test(navigator.userAgent);
  readonly navigateur = !this.natif && !this.dansDesktop;
  private readonly api = inject(ApplicationDesktopService);
  private readonly destroyRef = inject(DestroyRef);
  readonly version = signal<VersionDesktop | null>(null);
  readonly chargement = signal(false);
  readonly telechargement = signal(false);
  readonly erreur = signal('');

  constructor() { if (this.navigateur) this.charger(); }

  charger(): void {
    if (!this.navigateur || this.chargement() || this.telechargement()) return;
    this.chargement.set(true);
    this.erreur.set('');
    this.version.set(null);
    this.api.consulter().pipe(timeout(10000), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.chargement.set(false))).subscribe({
      next: v => this.version.set(v),
      error: () => this.erreur.set('Impossible de vérifier la disponibilité de l’application.'),
    });
  }

  disponible(): boolean {
    const v = this.version();
    return v?.disponible === true && v.signature_verifiee === true &&
      v.plateforme === 'windows' && v.architecture === 'x64' &&
      typeof v.version === 'string' && /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(v.version) &&
      v.version.length <= 64 && typeof v.taille_octets === 'number' &&
      Number.isSafeInteger(v.taille_octets) && v.taille_octets >= 2;
  }

  taille(): string {
    const octets = this.version()?.taille_octets;
    return octets ? `${(octets / 1048576).toFixed(1).replace('.', ',')} Mo` : '';
  }

  telecharger(): void {
    const version = this.version();
    if (!this.navigateur || !this.disponible() || !version || this.telechargement()) return;
    this.telechargement.set(true);
    this.erreur.set('');
    this.api.telecharger().pipe(timeout(900000), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.telechargement.set(false))).subscribe({
      next: blob => {
        if (!blob.size) {
          this.erreur.set('Le fichier téléchargé est vide. Vérifiez à nouveau la disponibilité.');
          return;
        }
        if (blob.size !== version.taille_octets) {
          this.erreur.set('La taille du fichier ne correspond pas à la version annoncée. Vérifiez à nouveau la disponibilité.');
          return;
        }
        let url: string | null = null;
        let lien: HTMLAnchorElement | null = null;
        try {
          url = URL.createObjectURL(blob);
          lien = document.createElement('a');
          lien.href = url;
          lien.download = `NAFORE-DIAMA-${version.version}-x64-Setup.exe`;
          document.body.appendChild(lien);
          lien.click();
        } catch {
          this.erreur.set('Le navigateur n’a pas pu enregistrer le fichier.');
        } finally {
          lien?.remove();
          if (url !== null) {
            const adresse = url;
            setTimeout(() => URL.revokeObjectURL(adresse), 60000);
          }
        }
      },
      error: () => this.erreur.set('Le téléchargement a échoué. Vérifiez votre connexion puis réessayez.'),
    });
  }
}

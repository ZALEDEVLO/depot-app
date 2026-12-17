import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { defer, finalize, switchMap, timeout } from 'rxjs';
import { API_BASE_URL } from '../../../core/config/api.config';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-invitation-client',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './invitation-client.html',
  styleUrls: ['./invitation-client.scss', '../auth-design.scss'],
})
export class InvitationClientPage {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = `${inject(API_BASE_URL).replace(/\/+$/, '')}/comptes`;

  readonly vendeur = this.route.snapshot.data['vendeur'] === true;
  readonly utilisateur = this.auth.utilisateur;
  private readonly jeton = new URLSearchParams(this.route.snapshot.fragment ?? '').get('invitation');
  readonly aUnLien = !!this.jeton;
  readonly enCours = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly lien = signal('');
  readonly invitation = signal<{ email: string; telephone?: string; nom_depot: string } | null>(null);
  readonly compteCree = signal(false);
  readonly resultatIncertain = signal(false);
  readonly indicatifs: readonly { code: string; nom: string }[] = [
    { code: '224', nom: 'Guinée' },
    { code: '223', nom: 'Mali' },
    { code: '221', nom: 'Sénégal' },
    { code: '225', nom: 'Côte d’Ivoire' },
    { code: '226', nom: 'Burkina Faso' },
    { code: '227', nom: 'Niger' },
    { code: '228', nom: 'Togo' },
    { code: '229', nom: 'Bénin' },
    { code: '222', nom: 'Mauritanie' },
    { code: '232', nom: 'Sierra Leone' },
    { code: '231', nom: 'Liberia' },
    { code: '220', nom: 'Gambie' },
    { code: '245', nom: 'Guinée-Bissau' },
    { code: '212', nom: 'Maroc' },
    { code: '213', nom: 'Algérie' },
    { code: '216', nom: 'Tunisie' },
    { code: '33', nom: 'France' },
    { code: '32', nom: 'Belgique' },
  ];
  readonly formulaireVendeur = this.fb.group({
    indicatif: ['221', [Validators.required]],
    telephone: ['', [Validators.required, Validators.maxLength(30)]],
  });
  readonly formulaireClient = this.fb.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    adresse: [''],
    mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
    confirmation_mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
  });

  constructor() {
    if (!this.vendeur && this.jeton && !this.utilisateur()) this.verifier();
  }

  readonly mdpVisible = signal(false);
  readonly confirmationVisible = signal(false);

  basculerMdp(): void {
    this.mdpVisible.update((valeur) => !valeur);
  }

  basculerConfirmation(): void {
    this.confirmationVisible.update((valeur) => !valeur);
  }

  creerInvitation(): void {
    if (this.enCours() || this.utilisateur()?.role !== 'VENDEUR') return;
    const telephone = this.formulaireVendeur.controls.telephone;
    telephone.setValue(telephone.value.trim());
    this.formulaireVendeur.markAllAsTouched();
    if (this.formulaireVendeur.invalid) return;
    this.lien.set('');
    this.information.set('');
    this.envoyer<{ chemin: string; expire_dans_heures: number }>(
      'invitations-client/', { indicatif: this.formulaireVendeur.controls.indicatif.value, telephone: telephone.value },
    ).subscribe({
      next: ({ chemin, expire_dans_heures }) => {
        if (!/^\/creer-un-compte#invitation=[A-Za-z0-9_-]{1,128}$/.test(chemin)) {
          this.erreur.set('Le serveur n’a pas renvoyé un lien d’invitation valide.');
          return;
        }
        this.lien.set(new URL(chemin, window.location.origin).href);
        this.information.set(`Invitation créée. Elle expire dans ${expire_dans_heures} heures.`);
      },
      error: (erreur: unknown) => this.afficherErreur(erreur),
    });
  }

  async copier(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.lien());
      this.information.set('Lien copié. Transmettez-le uniquement au client invité.');
    } catch {
      this.information.set('Copie automatique indisponible. Sélectionnez et copiez le lien affiché.');
    }
  }

  verifier(): void {
    if (this.enCours() || !this.jeton || this.utilisateur()) return;
    this.envoyer<{ email: string; telephone?: string; nom_depot: string }>(
      'invitations-client/verifier/', { invitation: this.jeton },
    ).subscribe({
      next: (invitation) => this.invitation.set(invitation),
      error: (erreur: unknown) => this.afficherErreur(erreur),
    });
  }

  inscrire(): void {
    if (this.enCours() || this.compteCree() || this.resultatIncertain() || !this.invitation() || !this.jeton || this.utilisateur()) return;
    const f = this.formulaireClient;
    for (const champ of ['nom', 'email', 'adresse'] as const) {
      f.controls[champ].setValue(f.controls[champ].value.trim());
    }
    f.markAllAsTouched();
    this.erreur.set('');
    if (f.invalid) {
      this.erreur.set('Vérifiez les champs obligatoires et les longueurs indiquées.');
      return;
    }
    const donnees = f.getRawValue();
    if (donnees.mot_de_passe !== donnees.confirmation_mot_de_passe) {
      this.erreur.set('Les mots de passe ne correspondent pas.');
      return;
    }
    this.envoyer('inscription/', { ...donnees, invitation: this.jeton }).subscribe({
      next: () => {
        f.reset();
        this.compteCree.set(true);
      },
      error: (erreur: unknown) => {
        if (!(erreur instanceof HttpErrorResponse) || erreur.status === 0 || erreur.status >= 500) {
          this.resultatIncertain.set(true);
          f.controls.mot_de_passe.reset();
          f.controls.confirmation_mot_de_passe.reset();
          this.erreur.set('La création n’a pas pu être confirmée. Essayez de vous connecter avant de refaire une inscription.');
        } else {
          this.afficherErreur(erreur);
        }
      },
    });
  }

  private envoyer<T>(route: string, corps: object) {
    this.erreur.set('');
    this.enCours.set(true);
    return defer(() => this.http.get<{ csrfToken: string }>(`${this.api}/csrf/`)).pipe(
      switchMap(({ csrfToken }) => this.http.post<T>(`${this.api}/${route}`, corps, {
        headers: { 'X-CSRFToken': csrfToken },
      })),
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.enCours.set(false)),
    );
  }

  private afficherErreur(erreur: unknown): void {
    if (erreur instanceof HttpErrorResponse && erreur.status === 400) {
      const corps = erreur.error;
      const messages = ['invitation', 'depot', 'email', 'nom', 'indicatif', 'telephone', 'adresse', 'mot_de_passe', 'confirmation_mot_de_passe', 'non_field_errors']
        .flatMap((cle) => [corps?.[cle]].flat())
        .filter((valeur): valeur is string => typeof valeur === 'string');
      this.erreur.set(messages.join(' ') || 'Vérifiez les informations saisies.');
    } else if (erreur instanceof HttpErrorResponse && (erreur.status === 401 || erreur.status === 403)) {
      this.erreur.set('Accès refusé. Actualisez la page et vérifiez votre session.');
    } else {
      this.erreur.set('Impossible de joindre le service. Réessayez.');
    }
  }
}

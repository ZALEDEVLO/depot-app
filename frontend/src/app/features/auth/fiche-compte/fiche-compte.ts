import { ApplicationMobile } from './application-mobile/application-mobile';
import { ApplicationDesktop } from './application-desktop/application-desktop';
import { IdentiteClientService } from '../../../core/auth/identite-client.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { ProfilCompte, ProfilCompteService } from '../../../core/auth/profil-compte.service';
import { INDICATIFS } from '../../../core/auth/indicatifs';

@Component({
  selector: 'app-fiche-compte',
  imports: [ReactiveFormsModule, ApplicationMobile, ApplicationDesktop],
  templateUrl: './fiche-compte.html',
  styleUrl: './fiche-compte.scss',
})
export class FicheCompte {
  private readonly api = inject(ProfilCompteService);
  readonly identiteClient = inject(IdentiteClientService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly deconnexion = output<void>();
  readonly motDePasseChange = output<string>();
  readonly profil = signal<ProfilCompte | null>(null);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly bloque = signal(false);
  readonly mode = signal<'lecture' | 'profil' | 'depot' | 'securite'>('lecture');
  readonly champs = ['nom', 'email', 'telephone', 'adresse'] as const;
  readonly libelles = { nom: 'Nom complet', email: 'Adresse e-mail', telephone: 'Téléphone', adresse: 'Adresse' };
  readonly indicatifs = INDICATIFS;
  readonly visibles = signal<Record<string, boolean>>({});
  readonly formulaire = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    telephone: ['', [Validators.required, Validators.maxLength(30)]],
    indicatif: ['224'],
    adresse: [''],
    mot_de_passe_actuel: ['', Validators.maxLength(1024)],
  });
  readonly depot = this.fb.nonNullable.group({
    nom_depot: ['', [Validators.required, Validators.maxLength(150)]],
  });
  readonly securite = this.fb.nonNullable.group({
    mot_de_passe_actuel: ['', [Validators.required, Validators.maxLength(1024)]],
    nouveau_mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
    confirmation_mot_de_passe: ['', [Validators.required, Validators.maxLength(1024)]],
  });

  constructor() { this.charger(); }

  charger(): void {
    if (this.chargement() || this.envoi() || this.bloque()) { return; }
    this.chargement.set(true);
    this.erreur.set('');
    this.profil.set(null);
    this.api.lire().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.chargement.set(false)))
      .subscribe({ next: profil => { this.profil.set(profil); this.mode.set('lecture'); if (profil.role === 'CLIENT') { this.identiteClient.charger(true); } },
        error: erreur => this.erreur.set(this.message(erreur)) });
  }

  ouvrir(mode: 'profil' | 'depot' | 'securite'): void {
    const profil = this.profil();
    if (!profil || this.envoi() || this.bloque() || (mode === 'depot' && profil.role !== 'VENDEUR')) { return; }
    this.effacerSecrets();
    const [indicatif, numero] = profil.role === 'CLIENT' ? this.separerTelephone(profil.telephone) : ['224', profil.telephone];
    this.formulaire.reset({ nom: profil.nom, email: profil.email, indicatif, telephone: numero, adresse: profil.adresse, mot_de_passe_actuel: '' });
    this.visibles.set({});
    this.depot.reset({ nom_depot: profil.depot.nom_depot });
    this.mode.set(mode);
    this.information.set(''); this.erreur.set('');
  }

  annuler(): void {
    if (this.envoi() || this.bloque()) { return; }
    this.effacerSecrets(); this.mode.set('lecture'); this.erreur.set('');
  }

  enregistrerProfil(): void {
    const profil = this.profil();
    if (!profil || this.mode() !== 'profil' || this.envoi() || this.bloque()) { return; }
    for (const nom of ['nom', 'email', 'telephone', 'adresse'] as const) {
      const controle = this.formulaire.controls[nom]; controle.setValue(controle.value.trim());
    }
    this.formulaire.markAllAsTouched();
    const v = this.formulaire.getRawValue();
    if (this.formulaire.invalid || (profil.role === 'VENDEUR' && !v.adresse)) {
      this.erreur.set('Vérifiez les champs obligatoires et les formats. L’adresse du vendeur est obligatoire.'); return;
    }
    const client = profil.role === 'CLIENT';
    const telephoneChange = client && this.canoniqueSaisi(v.indicatif, v.telephone) !== this.canoniqueStocke(profil.telephone);
    const confirmation = v.email !== profil.email || telephoneChange;
    if (confirmation && !v.mot_de_passe_actuel) {
      this.erreur.set(telephoneChange
        ? 'Confirmez votre mot de passe actuel pour modifier votre numéro de téléphone ou votre adresse e-mail.'
        : 'Confirmez votre mot de passe actuel pour modifier l’adresse e-mail.');
      return;
    }
    const { mot_de_passe_actuel, indicatif, ...base } = v;
    const donnees = client ? (telephoneChange ? { ...base, indicatif } : { ...base, telephone: profil.telephone }) : base;
    this.enregistrer(this.api.modifier(confirmation ? { ...donnees, mot_de_passe_actuel } : donnees), 'Vos informations ont été enregistrées.');
  }

  enregistrerDepot(): void {
    if (this.profil()?.role !== 'VENDEUR' || this.mode() !== 'depot' || this.envoi() || this.bloque()) { return; }
    this.depot.controls.nom_depot.setValue(this.depot.controls.nom_depot.value.trim());
    this.depot.markAllAsTouched();
    if (this.depot.invalid) { this.erreur.set('Saisissez un nom de dépôt de 1 à 150 caractères.'); return; }
    this.enregistrer(this.api.renommer(this.depot.controls.nom_depot.value), 'Le nom du dépôt a été enregistré.');
  }

  changerMotDePasse(): void {
    if (this.mode() !== 'securite' || this.envoi() || this.bloque()) { return; }
    this.securite.markAllAsTouched();
    const v = this.securite.getRawValue();
    if (this.securite.invalid || !v.nouveau_mot_de_passe.trim()) {
      this.erreur.set('Renseignez les trois champs du mot de passe.'); return;
    }
    if (v.nouveau_mot_de_passe !== v.confirmation_mot_de_passe) {
      this.erreur.set('Les mots de passe ne correspondent pas.'); return;
    }
    this.envoi.set(true); this.erreur.set('');
    this.api.changerMotDePasse(v).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.envoi.set(false); this.effacerSecrets(); }))
      .subscribe({ next: reponse => { this.profil.set(null); this.motDePasseChange.emit(reponse.detail); }, error: erreur => this.echec(erreur) });
  }

  initiales(nom: string): string {
    const lettres = nom.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(mot => mot.charAt(0));
    return lettres.join('').toUpperCase() || '?';
  }

  formaterTelephone(tel: string): string {
    const [code, reste] = this.separerTelephone(tel);
    if (!tel.trim().startsWith('+') || !INDICATIFS.some(i => i.code === code)) { return tel; }
    const groupes = [reste.slice(0, 3), ...(reste.slice(3).match(/\d{1,2}/g) ?? [])];
    return `+${code} ${groupes.join(' ')}`.trim();
  }

  basculer(cle: string): void {
    this.visibles.update(etat => ({ ...etat, [cle]: !etat[cle] }));
  }

  visible(cle: string): boolean {
    return this.visibles()[cle] === true;
  }

  confirmationRequise(): boolean {
    const profil = this.profil();
    if (!profil) { return false; }
    const v = this.formulaire.getRawValue();
    const telephone = profil.role === 'CLIENT'
      && this.canoniqueSaisi(v.indicatif, v.telephone) !== this.canoniqueStocke(profil.telephone);
    return v.email.trim() !== profil.email || telephone;
  }

  forceMotDePasse(): { niveau: number; libelle: string } {
    const v = this.securite.controls.nouveau_mot_de_passe.value;
    let score = 0;
    if (v.length >= 8) { score++; }
    if (v.length >= 12) { score++; }
    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) { score++; }
    if (/\d/.test(v)) { score++; }
    if (/[^A-Za-z0-9]/.test(v)) { score++; }
    const niveau = v.length < 8 ? 1 : score <= 2 ? 2 : score === 3 ? 3 : 4;
    const libelles = ['', 'Mot de passe faible', 'Mot de passe moyen', 'Mot de passe correct', 'Mot de passe solide'];
    return { niveau, libelle: libelles[niveau] };
  }

  private separerTelephone(tel: string): [string, string] {
    const t = tel.trim();
    if (t.startsWith('+')) {
      const chiffres = t.slice(1);
      const trouve = [...INDICATIFS].sort((a, b) => b.code.length - a.code.length).find(i => chiffres.startsWith(i.code));
      if (trouve) { return [trouve.code, chiffres.slice(trouve.code.length)]; }
    }
    return ['224', t.replace(/^\+/, '')];
  }

  private canoniqueSaisi(indicatif: string, numero: string): string {
    const brut = numero.trim();
    const chiffres = brut.replace(/\D/g, '');
    if (brut.startsWith('+')) { return `+${chiffres}`; }
    if (brut.startsWith('00')) { return `+${chiffres.slice(2)}`; }
    const national = chiffres.startsWith('0') && chiffres.length > 8 ? chiffres.slice(1) : chiffres;
    return `+${indicatif}${national}`;
  }

  private canoniqueStocke(tel: string): string {
    const t = tel.trim();
    const chiffres = t.replace(/\D/g, '');
    return t.startsWith('+') ? `+${chiffres}` : `+224${chiffres}`;
  }

  private enregistrer(requete: Observable<ProfilCompte>, message: string): void {
    this.envoi.set(true); this.erreur.set(''); this.information.set('');
    requete.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.envoi.set(false); this.effacerSecrets(); }))
      .subscribe({ next: profil => { this.profil.set(profil); this.mode.set('lecture'); this.information.set(message); }, error: erreur => this.echec(erreur) });
  }

  private echec(erreur: unknown): void {
    this.erreur.set(this.message(erreur));
    if (!(erreur instanceof HttpErrorResponse) || erreur.status !== 400) {
      this.bloque.set(true);
      this.erreur.update(texte => texte + ' Aucun nouvel envoi n’est autorisé. Déconnectez-vous puis reconnectez-vous pour vérifier les valeurs enregistrées avant de recommencer.');
    }
  }

  private effacerSecrets(): void {
    this.formulaire.controls.mot_de_passe_actuel.reset(''); this.securite.reset(); this.visibles.set({});
  }

  private message(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 0) { return 'Impossible de joindre le serveur. Le résultat doit être vérifié.'; }
      if (erreur.status === 400 && erreur.error && typeof erreur.error === 'object') {
        return Object.values(erreur.error).flat().filter(v => typeof v === 'string').join(' ') || 'Vérifiez les informations saisies.';
      }
      if (erreur.status === 401 || erreur.status === 403) { return 'Accès refusé. Vérifiez votre session et vos droits.'; }
    }
    return 'Cette opération est indisponible pour le moment.';
  }
}

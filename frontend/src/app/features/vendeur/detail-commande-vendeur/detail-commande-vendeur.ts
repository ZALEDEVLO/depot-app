import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subscription, distinctUntilChanged, finalize, map } from 'rxjs';
import { StatutCommande } from '../../../core/commandes/commandes.models';
import { CommandeVendeur } from '../../../core/commandes-vendeur/commandes-vendeur.models';
import { CommandesVendeurService } from '../../../core/commandes-vendeur/commandes-vendeur.service';
import { PaiementVendeur } from './paiement-vendeur/paiement-vendeur';

type ActionVendeur = 'confirmer' | 'refuser' | 'annuler' | 'preparer' | 'prete' | 'terminer';
interface ConfirmationAction {
  readonly action: ActionVendeur;
  readonly motif: string;
  readonly commandeId: string;
  readonly statut: StatutCommande;
  readonly modeReception: CommandeVendeur['mode_reception'];
}

@Component({
  selector: 'app-detail-commande-vendeur',
  imports: [ReactiveFormsModule, RouterLink, PaiementVendeur],
  templateUrl: './detail-commande-vendeur.html',
  styleUrl: './detail-commande-vendeur.scss',
})
export class DetailCommandeVendeur {
  private readonly service = inject(CommandesVendeurService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private commandeId: string | null = null;
  private lecture?: Subscription;
  private actionEnCours?: Subscription;
  private generation = 0;

  private readonly libelles: Record<StatutCommande, string> = {
    EN_ATTENTE: 'En attente', CONFIRMEE: 'Confirmée', EN_PREPARATION: 'En préparation',
    PRETE: 'Prête', EXPEDIEE: 'Expédiée', TERMINEE: 'Terminée', REFUSEE: 'Refusée', ANNULEE: 'Annulée',
  };
  private readonly statutsAttendus: Record<ActionVendeur, StatutCommande> = {
    confirmer: 'CONFIRMEE', refuser: 'REFUSEE', annuler: 'ANNULEE',
    preparer: 'EN_PREPARATION', prete: 'PRETE', terminer: 'TERMINEE',
  };
  private readonly messagesSucces: Record<ActionVendeur, string> = {
    confirmer: 'La commande a été confirmée.',
    refuser: 'La commande a été refusée.',
    annuler: 'La commande a été annulée.',
    preparer: 'La préparation de la commande a commencé.',
    prete: 'La commande est prête pour le retrait.',
    terminer: 'Le retrait a été terminé.',
  };
  readonly commande = signal<CommandeVendeur | null>(null);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly information = signal('');
  readonly verificationNecessaire = signal(false);
  readonly confirmation = signal<ConfirmationAction | null>(null);
  readonly actionMotif = signal<'refuser' | 'annuler'>('refuser');
  readonly motif = new FormControl('', {
    nonNullable: true, validators: [Validators.required, Validators.maxLength(2000)],
  });

  // Compatibilite : peutTraiter reste le controle de confirmation/refus en attente.
  readonly peutTraiter = computed(() =>
    this.commande()?.statut === 'EN_ATTENTE' &&
    !this.chargement() && !this.envoi() && !this.verificationNecessaire(),
  );
  readonly actionsDisponibles = computed<readonly ActionVendeur[]>(() => {
    const commande = this.commande();
    if (!commande || this.chargement() || this.envoi() || this.verificationNecessaire()) return [];
    if (commande.statut === 'EN_ATTENTE') return ['confirmer', 'refuser', 'annuler'];
    if (commande.statut === 'CONFIRMEE') {
      return commande.mode_reception === 'RETRAIT_DEPOT' ? ['preparer', 'annuler'] : ['annuler'];
    }
    if (commande.mode_reception !== 'RETRAIT_DEPOT') return [];
    if (commande.statut === 'EN_PREPARATION') return ['prete'];
    if (commande.statut === 'PRETE') return ['terminer'];
    return [];
  });
  readonly peutAgir = computed(() => this.actionsDisponibles().length > 0);
  readonly motifDisponible = computed(() =>
    this.actionsDisponibles().includes('refuser') || this.actionsDisponibles().includes('annuler'),
  );

  constructor() {
    this.route.paramMap.pipe(
      map((parametres) => parametres.get('id')),
      distinctUntilChanged(), takeUntilDestroyed(this.destroyRef),
    ).subscribe((id) => this.changerCommande(id));
  }

  actualiser(): void {
    if (this.commandeId === null || this.chargement() || this.envoi()) return;
    const id = this.commandeId;
    const generation = this.generation;
    this.chargement.set(true);
    this.commande.set(null);
    this.confirmation.set(null);
    this.erreur.set('');
    this.information.set('');
    this.lecture = this.service.obtenir(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (this.estCourante(id, generation)) this.chargement.set(false); }),
    ).subscribe({
      next: (commande) => {
        if (!this.estCourante(id, generation)) return;
        if (commande.id !== id) {
          this.verificationNecessaire.set(true);
          this.erreur.set('La réponse ne correspond pas à la commande demandée.');
          return;
        }
        this.commande.set(commande);
        this.verificationNecessaire.set(false);
      },
      error: (erreur: unknown) => {
        if (this.estCourante(id, generation)) this.erreur.set(this.messageErreur(erreur));
      },
    });
  }

  preparer(action: ActionVendeur): void {
    if (!this.actionsDisponibles().includes(action) || this.confirmation() !== null) return;
    const commande = this.commande();
    if (!commande) return;
    this.erreur.set('');
    this.information.set('');
    let motif = '';
    if (action === 'refuser' || action === 'annuler') {
      this.actionMotif.set(action);
      motif = this.motif.value.trim();
      this.motif.setValue(motif);
      this.motif.markAsTouched();
      if (this.motif.invalid) return;
    }
    this.confirmation.set({
      action, motif, commandeId: commande.id,
      statut: commande.statut, modeReception: commande.mode_reception,
    });
  }

  revenir(): void {
    if (!this.envoi()) this.confirmation.set(null);
  }

  executerAction(): void {
    const id = this.commandeId;
    const choix = this.confirmation();
    if (id === null || choix === null || !this.actionsDisponibles().includes(choix.action)) return;
    const commande = this.commande();
    if (!commande || choix.commandeId !== id || choix.statut !== commande.statut ||
      choix.modeReception !== commande.mode_reception) {
      this.confirmation.set(null);
      this.verificationNecessaire.set(true);
      this.erreur.set('L’état de la commande a changé. Actualisez le détail avant de confirmer de nouveau.');
      return;
    }
    const generation = this.generation;
    this.confirmation.set(null);
    this.envoi.set(true);
    this.erreur.set('');
    this.information.set('');
    this.actionEnCours = this.demandeAction(id, choix).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (this.estCourante(id, generation)) this.envoi.set(false); }),
    ).subscribe({
      next: (commandeActuelle) => {
        if (!this.estCourante(id, generation)) return;
        if (commandeActuelle.id !== id) {
          this.verificationNecessaire.set(true);
          this.erreur.set('Réponse incohérente. Actualisez le détail avant toute nouvelle tentative.');
          return;
        }
        this.commande.set(commandeActuelle);
        this.motif.reset('');
        if (commandeActuelle.statut !== this.statutsAttendus[choix.action]) {
          this.verificationNecessaire.set(true);
          this.information.set('Réponse reçue. Vérifiez le statut affiché et actualisez le détail.');
        } else {
          this.verificationNecessaire.set(false);
          this.information.set(this.messagesSucces[choix.action]);
        }
      },
      error: (erreur: unknown) => {
        if (!this.estCourante(id, generation)) return;
        this.verificationNecessaire.set(true);
        this.erreur.set(this.messageErreur(erreur) + ' Actualisez le détail avant toute nouvelle tentative.');
      },
    });
  }

  libelleStatut(statut: StatutCommande): string {
    return this.libelles[statut] ?? statut;
  }
  libelleAction(action: ActionVendeur): string {
    return {
      confirmer: 'Confirmer cette commande', refuser: 'Refuser cette commande',
      annuler: 'Annuler cette commande', preparer: 'Commencer la préparation',
      prete: 'Marquer comme prête', terminer: 'Terminer le retrait',
    }[action];
  }
  libelleConfirmation(action: ActionVendeur): string {
    return {
      confirmer: 'Oui, confirmer la commande', refuser: 'Oui, refuser la commande',
      annuler: 'Oui, annuler la commande', preparer: 'Oui, commencer la préparation',
      prete: 'Oui, marquer la commande prête', terminer: 'Oui, terminer le retrait',
    }[action];
  }

  private demandeAction(id: string, choix: ConfirmationAction): Observable<CommandeVendeur> {
    switch (choix.action) {
      case 'confirmer': return this.service.confirmer(id);
      case 'refuser': return this.service.refuser(id, choix.motif);
      case 'annuler': return this.service.annuler(id, choix.motif);
      case 'preparer': return this.service.commencerPreparation(id);
      case 'prete': return this.service.marquerPrete(id);
      case 'terminer': return this.service.terminerRetrait(id);
    }
  }

  private estCourante(id: string, generation: number): boolean {
    return this.commandeId === id && this.generation === generation;
  }
  private changerCommande(id: string | null): void {
    this.generation += 1;
    this.lecture?.unsubscribe();
    this.actionEnCours?.unsubscribe();
    this.commandeId = null;
    this.chargement.set(false);
    this.envoi.set(false);
    this.commande.set(null);
    this.confirmation.set(null);
    this.verificationNecessaire.set(false);
    this.erreur.set('');
    this.information.set('');
    this.motif.reset('');
    this.actionMotif.set('refuser');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (id === null || !uuid.test(id)) {
      this.erreur.set('L’identifiant de commande est invalide.');
      return;
    }
    this.commandeId = id;
    this.actualiser();
  }
  private messageErreur(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 404) return 'Commande introuvable ou inaccessible dans ce dépôt.';
      if (erreur.status === 401 || erreur.status === 403)
        return 'Accès refusé. Vérifiez votre connexion avec le vendeur actif du dépôt.';
      if (erreur.status === 400) {
        const corps: unknown = erreur.error;
        if (typeof corps === 'object' && corps !== null) {
          const details = corps as Record<string, unknown>;
          for (const champ of ['paiement', 'stock', 'statut', 'client', 'produit', 'articles', 'total',
            'motif', 'mode_reception', 'non_field_errors', 'detail']) {
            const valeur = details[champ];
            if (typeof valeur === 'string' && valeur) return valeur;
            if (Array.isArray(valeur)) {
              const messages = valeur.filter((message): message is string => typeof message === 'string');
              if (messages.length) return messages.join(' ');
            }
          }
        }
        return 'L’opération a été refusée par le serveur.';
      }
    }
    return 'La réponse du serveur n’a pas pu être obtenue ou confirmée.';
  }
}

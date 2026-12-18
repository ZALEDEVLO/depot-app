import type { ResumePaiement } from '../paiements/paiements.models';

export type StatutCommande =
  | 'EN_ATTENTE'
  | 'CONFIRMEE'
  | 'EN_PREPARATION'
  | 'PRETE'
  | 'EXPEDIEE'
  | 'TERMINEE'
  | 'REFUSEE'
  | 'ANNULEE';

export type ModeReceptionCommande =
  | 'RETRAIT_DEPOT'
  | 'LIVRAISON';

export interface ArticleCommande {
  readonly id: string;
  readonly produit_id: string;
  readonly reference_produit: string;
  readonly nom_produit: string;
  readonly unite_vente: string;
  readonly quantite: string;
  readonly prix_unitaire: string;
  readonly total_ligne: string;
}

export interface Commande {
  readonly id: string;
  readonly numero_commande: string;
  readonly statut: StatutCommande;
  readonly mode_reception: ModeReceptionCommande;

  readonly nom_destinataire: string;
  readonly telephone_contact: string;
  readonly adresse_livraison: string;

  readonly commentaire_client: string;
  readonly motif_refus_annulation: string;

  readonly sous_total: string;
  readonly frais_livraison: string;
  readonly total: string;

  readonly date_commande: string;
  readonly modifie_le: string;

  readonly articles: readonly ArticleCommande[];

  readonly paiement?: ResumePaiement | null;
  readonly paiement_en_ligne?: boolean;
}

export interface PageCommandes {
  readonly count: number;
  readonly next: string | null;
  readonly previous: string | null;
  readonly results: readonly Commande[];
}

export interface PaginationCommandes {
  readonly page?: number;
  readonly page_size?: number;
}

export interface CreationCommande {
  readonly nom_destinataire: string;
  readonly telephone_contact: string;
  readonly commentaire_client?: string;
}

export interface AnnulationCommande {
  readonly motif?: string;
}

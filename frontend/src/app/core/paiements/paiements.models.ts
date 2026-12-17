export type StatutPaiement =
  | 'CREE'
  | 'EN_ATTENTE'
  | 'PAYE'
  | 'ECHEC'
  | 'ANNULE';

export type OriginePaiement = 'PAYDUNYA' | 'ESPECES';

export interface ResumePaiement {
  readonly statut: StatutPaiement;
  readonly montant: number;
  readonly paye_le: string | null;
  readonly origine?: OriginePaiement;
}

export interface Paiement extends ResumePaiement {
  readonly id: string;
  readonly devise: string;
  readonly url_paiement: string;
  readonly cree_le: string;
}

export interface StatutPaiementCommande {
  readonly commande: string;
  readonly paiement: Paiement | null;
}

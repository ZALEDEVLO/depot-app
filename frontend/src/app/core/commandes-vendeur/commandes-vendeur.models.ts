import {
  Commande,
  PaginationCommandes,
  StatutCommande,
} from '../commandes/commandes.models';

export interface ClientCommandeVendeur {
  readonly id: string;
  readonly nom: string;
  readonly email: string;
  readonly telephone: string;
}

export interface CommandeVendeur extends Commande {
  readonly client: ClientCommandeVendeur;
}

export interface PageCommandesVendeur {
  readonly count: number;
  readonly next: string | null;
  readonly previous: string | null;
  readonly results: readonly CommandeVendeur[];
}

export interface FiltresCommandesVendeur
  extends PaginationCommandes {
  readonly statut?: StatutCommande;
}

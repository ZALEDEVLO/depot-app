export interface ArticlePanier {
  readonly ligne_id: string;
  readonly produit_id: string;
  readonly reference: string;
  readonly nom: string;
  readonly unite_vente: string;
  readonly quantite: string;
  readonly prix_unitaire: string;
  readonly total_ligne: string;
  readonly disponible: boolean;
}

export interface Panier {
  readonly panier_id: string;
  readonly nombre_lignes: number;
  readonly articles: readonly ArticlePanier[];
  readonly total: string;
  readonly peut_commander: boolean;
}

export interface AjoutProduitPanier {
  readonly produit_id: string;
  readonly quantite: string;
}

export interface ModificationQuantitePanier {
  readonly quantite: string;
}

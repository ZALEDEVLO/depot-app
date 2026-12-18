export interface PageCatalogue<T> {
  readonly count: number;
  readonly next: string | null;
  readonly previous: string | null;
  readonly results: readonly T[];
}

export interface Categorie {
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  readonly image: string | null;
  readonly ordre_affichage: number;
}

export interface ImageProduit {
  readonly id: string;
  readonly image: string;
  readonly texte_alternatif: string;
  readonly miniature?: string | null;
  readonly ordre_affichage: number;
  readonly est_principale: boolean;
}

export interface Produit {
  readonly id: string;
  readonly reference: string;
  readonly nom: string;
  readonly description: string;
  readonly prix: string;
  readonly stock: string;
  readonly unite_vente: string;
  readonly quantite_minimale: string;
  readonly pas_quantite: string;
  readonly categorie: Categorie;
  readonly images: readonly ImageProduit[];
  readonly promo_active?: boolean;
  readonly prix_promo?: string | null;
  readonly promo_pourcentage?: string | null;
  readonly promo_fin?: string | null;
}

export interface ParametresPaginationCatalogue {
  readonly page?: number;
  readonly page_size?: number;
}

export interface FiltresProduits
  extends ParametresPaginationCatalogue {
  readonly search?: string;
  readonly categorie?: string;
}

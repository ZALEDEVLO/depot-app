import {
  ImageProduit,
  PageCatalogue,
} from '../catalogue/catalogue.models';

export interface CategorieVendeur {
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  readonly image: string | null;
  readonly active: boolean;
  readonly ordre_affichage: number;
  readonly cree_le: string;
  readonly modifie_le: string;
}

export interface ProduitVendeur {
  readonly id: string;
  readonly categorie_id: string;
  readonly categorie_nom: string;
  readonly promo_pourcentage?: string | null;
  readonly promo_active?: boolean;
  readonly prix_promo?: string | null;
  readonly reference: string;
  readonly nom: string;
  readonly description: string;
  readonly prix: string;
  readonly stock: string;
  readonly unite_vente: string;
  readonly quantite_minimale: string;
  readonly pas_quantite: string;
  readonly seuil_alerte_stock: string;
  readonly publie: boolean;
  readonly archive: boolean;
  readonly images: readonly ImageProduit[];
  readonly cree_le: string;
  readonly modifie_le: string;
}

export interface FiltresProduitsVendeur {
  readonly search?: string;
  readonly categorie?: string;
  readonly inclure_archives?: boolean;
  readonly page?: number;
  readonly page_size?: number;
}

export type PageProduitsVendeur = PageCatalogue<ProduitVendeur>;
export type PageCategoriesVendeur = PageCatalogue<CategorieVendeur>;

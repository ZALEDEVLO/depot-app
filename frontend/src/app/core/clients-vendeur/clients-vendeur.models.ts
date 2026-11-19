export interface ClientVendeur {
  readonly id: string;
  readonly nom: string;
  readonly email: string;
  readonly telephone: string;
  readonly adresse: string;
  readonly compte_actif: boolean;
  readonly cree_le: string;
  readonly modifie_le: string;
}

export interface PageClientsVendeur {
  readonly count: number;
  readonly next: string | null;
  readonly previous: string | null;
  readonly results: readonly ClientVendeur[];
}

export interface FiltresClientsVendeur {
  readonly search?: string;
  readonly page?: number;
  readonly page_size?: number;
}

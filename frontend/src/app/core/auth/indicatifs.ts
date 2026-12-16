export interface Indicatif {
  readonly code: string;
  readonly nom: string;
}

export const INDICATIFS: readonly Indicatif[] = [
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

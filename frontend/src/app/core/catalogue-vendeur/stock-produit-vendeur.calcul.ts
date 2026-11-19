export type SensStock = 'ajouter' | 'retirer';

export interface PreparationStock {
  readonly avant: string;
  readonly variation: string;
  readonly apres: string;
}

const MAXIMUM_MILLIEMES = 999999999999n;

function lireMilliemes(valeur: string): bigint {
  const texte = valeur.trim().replace(',', '.');
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(texte)) {
    throw new Error('Saisissez au maximum 9 chiffres entiers et 3 décimales, sans signe.');
  }
  const [entier, fraction = ''] = texte.split('.');
  return BigInt(entier) * 1000n + BigInt(fraction.padEnd(3, '0'));
}

function formaterMilliemes(valeur: bigint): string {
  const signe = valeur < 0n ? '-' : '';
  const absolue = valeur < 0n ? -valeur : valeur;
  return `${signe}${absolue / 1000n}.${String(absolue % 1000n).padStart(3, '0')}`;
}

export function preparerStock(
  stock: string,
  quantite: string,
  sens: SensStock,
): PreparationStock {
  if (sens !== 'ajouter' && sens !== 'retirer') {
    throw new Error('Choisissez Ajouter ou Retirer.');
  }
  const avant = lireMilliemes(stock);
  const quantiteMilliemes = lireMilliemes(quantite);
  if (quantiteMilliemes === 0n) {
    throw new Error('La quantité doit être strictement positive.');
  }
  const variation = sens === 'ajouter' ? quantiteMilliemes : -quantiteMilliemes;
  const apres = avant + variation;
  if (apres < 0n) {
    throw new Error('Le retrait demandé dépasse le stock affiché.');
  }
  if (apres > MAXIMUM_MILLIEMES) {
    throw new Error('Le stock résultant dépasse 999999999.999.');
  }
  return {
    avant: formaterMilliemes(avant),
    variation: formaterMilliemes(variation),
    apres: formaterMilliemes(apres),
  };
}

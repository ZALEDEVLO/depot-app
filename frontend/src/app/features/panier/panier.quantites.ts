export function milliemesPanier(valeur: string): bigint | null {
  const normalisee = valeur.trim().replace(',', '.');
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(normalisee)) return null;
  const [entier, fraction = ''] = normalisee.split('.');
  return BigInt(entier) * BigInt(1000) + BigInt(fraction.padEnd(3, '0'));
}

export function quantiteAvecPas(
  courante: string, pas: string, minimum: string, sens: -1 | 1,
): string | null {
  const q = milliemesPanier(courante);
  const p = milliemesPanier(pas);
  const m = milliemesPanier(minimum);
  if (q === null || p === null || m === null || q <= BigInt(0) || p <= BigInt(0) || m <= BigInt(0)) return null;
  const suivante = q + BigInt(sens) * p;
  if (suivante < m || suivante <= BigInt(0) || suivante > BigInt('999999999999')) return null;
  return `${suivante / BigInt(1000)}.${(suivante % BigInt(1000)).toString().padStart(3, '0')}`;
}

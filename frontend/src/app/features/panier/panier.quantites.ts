export function milliemesPanier(valeur: string): bigint | null {
  const normalisee = valeur.trim().replace(',', '.');

  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(normalisee)) {
    return null;
  }

  const [entier, fraction = ''] = normalisee.split('.');

  return (
    BigInt(entier) * BigInt(1000) +
    BigInt(fraction.padEnd(3, '0'))
  );
}

export function quantiteAvecPas(
  courante: string,
  _pas: string,
  _minimum: string,
  sens: -1 | 1,
): string | null {
  const q = milliemesPanier(courante);
  const demi = BigInt(500);
  const unite = BigInt(1000);
  const maximum = BigInt('999999999000');

  if (
    q === null ||
    (sens !== -1 && sens !== 1) ||
    !(q === demi || (q >= unite && q % unite === BigInt(0)))
  ) {
    return null;
  }

  let suivante: bigint;

  if (sens === 1) {
    suivante = q === demi ? unite : q + unite;
  } else {
    if (q === demi) {
      return null;
    }

    suivante = q === unite ? demi : q - unite;
  }

  if (suivante > maximum) {
    return null;
  }

  return (
    `${suivante / unite}.` +
    (suivante % unite).toString().padStart(3, '0')
  );
}
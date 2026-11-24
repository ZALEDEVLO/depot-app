import { describe, expect, it } from 'vitest';

import { quantiteAvecPas } from './panier.quantites';

describe('Quantités client : demi-unité puis entiers', () => {
  function ajuster(
    quantite: string,
    sens: -1 | 1,
  ): string | null {
    return quantiteAvecPas(
      quantite,
      '0.500',
      '0.500',
      sens,
    );
  }

  it('augmente selon 0,5 puis les entiers', () => {
    expect(ajuster('0.500', 1)).toBe('1.000');
    expect(ajuster('1.000', 1)).toBe('2.000');
    expect(ajuster('2.000', 1)).toBe('3.000');
    expect(ajuster('99.000', 1)).toBe('100.000');
  });

  it('diminue jusqu’à 0,5 sans passer en dessous', () => {
    expect(ajuster('3.000', -1)).toBe('2.000');
    expect(ajuster('2.000', -1)).toBe('1.000');
    expect(ajuster('1.000', -1)).toBe('0.500');
    expect(ajuster('0.500', -1)).toBeNull();
  });

  it('accepte la virgule décimale', () => {
    expect(ajuster('0,5', 1)).toBe('1.000');
  });

  it('refuse les valeurs hors de la séquence', () => {
    for (const valeur of [
      '',
      '0',
      '-1',
      '0.25',
      '0.75',
      '1.5',
      '2.5',
      'abc',
    ]) {
      expect(ajuster(valeur, 1)).toBeNull();
      expect(ajuster(valeur, -1)).toBeNull();
    }
  });

  it('respecte la borne technique du champ', () => {
    expect(ajuster('999999998.000', 1))
      .toBe('999999999.000');

    expect(ajuster('999999999.000', 1))
      .toBeNull();
  });
});

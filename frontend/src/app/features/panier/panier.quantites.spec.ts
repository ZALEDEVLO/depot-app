import { milliemesPanier, quantiteAvecPas } from './panier.quantites';

describe('Quantités du panier sans arrondi flottant', () => {
  it('lit les décimaux et la virgule sans imposer la règle de vente au parseur', () => {
    expect(milliemesPanier(' 1,125 ')).toBe(BigInt(1125));
    expect(milliemesPanier('2')).toBe(BigInt(2000));
    expect(milliemesPanier('999999999.999')).toBe(BigInt('999999999999'));
  });
  it('refuse les formats invalides et les précisions supérieures à trois', () => {
    for (const q of ['', '-1', 'abc', '1.0001', '1,2,3', '1000000000']) {
      expect(milliemesPanier(q)).toBeNull();
    }
  });
  it('suit la demi-unité puis les entiers dans les deux sens', () => {
    expect(quantiteAvecPas('0.5', '0.125', '3', 1)).toBe('1.000');
    expect(quantiteAvecPas('1', '0.125', '3', 1)).toBe('2.000');
    expect(quantiteAvecPas('2', '0.125', '3', -1)).toBe('1.000');
    expect(quantiteAvecPas('1', '0.125', '3', -1)).toBe('0.500');
  });
  it('ne descend pas sous la demi-unité et ne propose jamais zéro', () => {
    expect(quantiteAvecPas('0.5', '1', '1', -1)).toBeNull();
    expect(quantiteAvecPas('0', '1', '1', 1)).toBeNull();
    expect(quantiteAvecPas('0.125', '0.125', '0.125', -1)).toBeNull();
  });
  it('utilise la règle client indépendamment des anciennes métadonnées', () => {
    for (const p of ['0', '-1', 'abc', '']) {
      expect(quantiteAvecPas('2', p, '1', 1)).toBe('3.000');
    }
    expect(quantiteAvecPas('2', '1', '0', 1)).toBe('3.000');
    expect(quantiteAvecPas('1.5', '1', '1', 1)).toBeNull();
  });
  it('respecte le plus grand entier représentable dans le champ', () => {
    expect(quantiteAvecPas('999999999', '1', '0.5', 1)).toBeNull();
    expect(quantiteAvecPas('999999998', '1', '0.5', 1)).toBe('999999999.000');
    expect(quantiteAvecPas('999999999.999', '0.001', '0.001', 1)).toBeNull();
  });
});

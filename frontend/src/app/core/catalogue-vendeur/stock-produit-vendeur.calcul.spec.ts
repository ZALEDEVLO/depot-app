import { preparerStock } from './stock-produit-vendeur.calcul';

describe('preparerStock', () => {
  it('calcule un ajout à trois décimales', () => {
    expect(preparerStock('10.000', '2.500', 'ajouter')).toEqual({ avant: '10.000', variation: '2.500', apres: '12.500' });
  });
  it('accepte une virgule et les espaces extérieurs', () => {
    expect(preparerStock('10.000', ' 2,5 ', 'retirer').apres).toBe('7.500');
  });
  it('évite les erreurs de calcul binaire sur les fractions', () => {
    expect(preparerStock('0.100', '0.200', 'ajouter').apres).toBe('0.300');
  });
  it('permet un retrait ramenant le stock à zéro', () => {
    expect(preparerStock('0.001', '0.001', 'retirer').apres).toBe('0.000');
  });
  it('refuse une quantité nulle', () => {
    expect(() => preparerStock('10.000', '0.000', 'ajouter')).toThrow('strictement positive');
  });
  it('refuse les signes, exposants, textes et valeurs vides', () => {
    for (const valeur of ['-1', '+1', '1e2', 'abc', '', '1 000', '.5']) {
      expect(() => preparerStock('10.000', valeur, 'ajouter')).toThrow();
    }
  });
  it('refuse plus de trois décimales', () => {
    expect(() => preparerStock('10.000', '1.0001', 'ajouter')).toThrow();
  });
  it('refuse plus de neuf chiffres entiers', () => {
    expect(() => preparerStock('10.000', '1000000000', 'ajouter')).toThrow();
  });
  it('refuse un retrait supérieur au stock affiché', () => {
    expect(() => preparerStock('1.000', '1.001', 'retirer')).toThrow('dépasse le stock');
  });
  it('contrôle la borne maximale du stock', () => {
    expect(preparerStock('999999999.998', '0.001', 'ajouter').apres).toBe('999999999.999');
    expect(() => preparerStock('999999999.999', '0.001', 'ajouter')).toThrow('dépasse');
  });
});

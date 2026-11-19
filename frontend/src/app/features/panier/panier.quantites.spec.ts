import { milliemesPanier, quantiteAvecPas } from './panier.quantites';

describe('Quantités du panier sans arrondi flottant',()=>{
  it('lit les décimaux et la virgule sans conversion flottante',()=>{
    expect(milliemesPanier(' 1,125 ')).toBe(BigInt(1125));
    expect(milliemesPanier('2')).toBe(BigInt(2000));
    expect(milliemesPanier('999999999.999')).toBe(BigInt('999999999999'));
  });
  it('refuse les formats invalides et les précisions supérieures à trois',()=>{
    for(const q of ['', '-1','abc','1.0001','1,2,3','1000000000']) expect(milliemesPanier(q)).toBeNull();
  });
  it('additionne et soustrait exactement le pas fractionnaire',()=>{
    expect(quantiteAvecPas('0.200','0.100','0.100',1)).toBe('0.300');
    expect(quantiteAvecPas('0.300','0.100','0.100',-1)).toBe('0.200');
    expect(quantiteAvecPas('2','0.125','0.125',1)).toBe('2.125');
  });
  it('ne descend pas sous le minimum et ne propose jamais zero',()=>{
    expect(quantiteAvecPas('1','1','1',-1)).toBeNull();
    expect(quantiteAvecPas('0.125','0.125','0.125',-1)).toBeNull();
  });
  it('refuse les métadonnées nulles ou invalides plutôt que de supposer un pas de un',()=>{
    for(const p of ['0','-1','abc','']) expect(quantiteAvecPas('2',p,'1',1)).toBeNull();
    expect(quantiteAvecPas('2','1','0',1)).toBeNull();
  });
  it('ne dépasse pas la plage décimale acceptée',()=>{
    expect(quantiteAvecPas('999999999.999','0.001','0.001',1)).toBeNull();
    expect(quantiteAvecPas('999999999.998','0.001','0.001',1)).toBe('999999999.999');
  });
});

import { Produit } from '../../core/catalogue/catalogue.models';
import { cleImageCatalogue, selectionnerImageCatalogue } from './catalogue.images';

describe('Sélection des images du catalogue', () => {
  const produit: Produit = {
    id:'produit-test', reference:'TEST', nom:'Boisson test', description:'', prix:'6500.00', stock:'1.000', unite_vente:'pack', quantite_minimale:'1.000', pas_quantite:'1.000',
    categorie:{id:'categorie',nom:'Boissons',description:'',image:null,ordre_affichage:0}, images:[],
  };
  function image(id: string, chemin: string, principale=false, ordre=0) {
    return {id,image:chemin,texte_alternatif:'',est_principale:principale,ordre_affichage:ordre};
  }
  const api='https://api.example.com/api', document='https://app.example.com/catalogue';
  it('privilégie la principale sans modifier les images reçues', () => {
    const images=[image('a','/media/a.jpg',false,0),image('b','/media/b.jpg',true,10)];
    expect(selectionnerImageCatalogue({...produit,images},api,document)?.url).toBe('https://api.example.com/media/b.jpg');
    expect(images.map((i)=>i.id)).toEqual(['a','b']);
  });
  it('utilise l’ordre d’affichage sans principale et le nom si le texte alternatif manque', () => {
    const visuel=selectionnerImageCatalogue({...produit,images:[image('a','/media/a.jpg',false,5),image('b','/media/b.jpg',false,1)]},api,document);
    expect(visuel).toEqual({url:'https://api.example.com/media/b.jpg',alternatif:'Boisson test'});
  });
  it('ne fabrique pas de photo si aucune image n’est disponible', () => {
    expect(selectionnerImageCatalogue(produit,api,document)).toBeNull();
    expect(selectionnerImageCatalogue({...produit,images:[image('a','   ')]},api,document)).toBeNull();
  });
  it('refuse les protocoles non HTTP et les URL contenant des identifiants', () => {
    for(const chemin of ['javascript:alert(1)','data:image/png;base64,AAAA','file:///tmp/photo.jpg','https://nom:secret@example.com/photo.jpg']) {
      expect(selectionnerImageCatalogue({...produit,images:[image('a',chemin)]},api,document)).toBeNull();
    }
  });
  it('résout les chemins relatifs sur l’origine API et conserve les URL absolues de CDN', () => {
    expect(selectionnerImageCatalogue({...produit,images:[image('a','media/a.jpg')]},api,document)?.url).toBe('https://api.example.com/media/a.jpg');
    expect(selectionnerImageCatalogue({...produit,images:[image('a','https://cdn.example.com/a.jpg')]},api,document)?.url).toBe('https://cdn.example.com/a.jpg');
    expect(selectionnerImageCatalogue({...produit,images:[image('a','/media/a.jpg')]},'/api',document)?.url).toBe('https://app.example.com/media/a.jpg');
  });
  it('ignore une image en échec pour ce produit sans affecter un autre produit', () => {
    const images=[image('a','/media/a.jpg',true),image('b','/media/b.jpg')];
    const echecs=new Set([cleImageCatalogue(produit.id,'https://api.example.com/media/a.jpg')]);
    expect(selectionnerImageCatalogue({...produit,images},api,document,echecs)?.url).toContain('/media/b.jpg');
    expect(selectionnerImageCatalogue({...produit,id:'autre',images},api,document,echecs)?.url).toContain('/media/a.jpg');
    echecs.add(cleImageCatalogue(produit.id,'https://api.example.com/media/b.jpg'));
    expect(selectionnerImageCatalogue({...produit,images},api,document,echecs)).toBeNull();
  });
});

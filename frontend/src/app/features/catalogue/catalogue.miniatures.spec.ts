import { describe, expect, it } from 'vitest';

import { Produit } from '../../core/catalogue/catalogue.models';
import { cleImageCatalogue, selectionnerImageCatalogue } from './catalogue.images';

const API = '/api';
const DOCUMENT = 'http://localhost:4200/';
const MINIATURE = 'http://127.0.0.1:8000/media/produits/miniatures/a_600.webp';
const URL_MINIATURE = 'http://localhost:4200/media/produits/miniatures/a_600.webp';
const URL_ORIGINALE = 'http://localhost:4200/media/produits/images/a.png';

function produit(miniature?: string | null): Produit {
  return {
    id: 'p1',
    nom: 'Riz',
    images: [{
      id: 'i1',
      image: '/media/produits/images/a.png',
      miniature,
      texte_alternatif: '',
      ordre_affichage: 0,
      est_principale: true,
    }],
  } as unknown as Produit;
}

describe('Miniatures du catalogue', () => {
  it('utilise la miniature quand elle est demandée', () => {
    const visuel = selectionnerImageCatalogue(produit(MINIATURE), API, DOCUMENT, new Set<string>(), 'miniature');
    expect(visuel?.url).toBe(URL_MINIATURE);
  });

  it('garde l’image d’origine par défaut', () => {
    const visuel = selectionnerImageCatalogue(produit(MINIATURE), API, DOCUMENT);
    expect(visuel?.url).toBe(URL_ORIGINALE);
  });

  it('revient à l’image d’origine si la miniature est indisponible', () => {
    const indisponibles = new Set<string>([cleImageCatalogue('p1', URL_MINIATURE)]);
    const visuel = selectionnerImageCatalogue(produit(MINIATURE), API, DOCUMENT, indisponibles, 'miniature');
    expect(visuel?.url).toBe(URL_ORIGINALE);
  });

  it('utilise l’image d’origine quand il n’y a pas de miniature', () => {
    const visuel = selectionnerImageCatalogue(produit(null), API, DOCUMENT, new Set<string>(), 'miniature');
    expect(visuel?.url).toBe(URL_ORIGINALE);
  });
});

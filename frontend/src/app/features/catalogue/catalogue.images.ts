import { Produit } from '../../core/catalogue/catalogue.models';

export interface VisuelCatalogue { readonly url: string; readonly alternatif: string; }

export type TailleImageCatalogue = 'miniature' | 'original';

export function cleImageCatalogue(produitId: string, url: string): string {
  return `${produitId}\n${url}`;
}

function resoudreUrl(chemin: string, baseApi: string, baseDocument: string): string | null {
  const brut = chemin.trim();
  if (!brut) return null;
  try {
    const origine = new URL(baseApi, baseDocument).origin;
    let url = new URL(brut, `${origine}/`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;

    if (
      baseApi.startsWith('/') && !baseApi.startsWith('//') &&
      ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      url.port === '8000' && url.pathname.startsWith('/media/')
    ) {
      url = new URL(url.pathname + url.search + url.hash, `${origine}/`);
    }
    return url.href;
  } catch { return null; }
}

export function selectionnerImageCatalogue(
  produit: Produit, baseApi: string, baseDocument: string,
  indisponibles: ReadonlySet<string> = new Set<string>(),
  taille: TailleImageCatalogue = 'original',
): VisuelCatalogue | null {
  const images = [...produit.images].sort((a, b) =>
    Number(b.est_principale) - Number(a.est_principale) || a.ordre_affichage - b.ordre_affichage,
  );
  for (const image of images) {
    const candidats = taille === 'miniature' && image.miniature
      ? [image.miniature, image.image]
      : [image.image];
    for (const candidat of candidats) {
      const url = resoudreUrl(candidat, baseApi, baseDocument);
      if (!url || indisponibles.has(cleImageCatalogue(produit.id, url))) continue;
      return { url, alternatif: image.texte_alternatif.trim() || produit.nom };
    }
  }
  return null;
}

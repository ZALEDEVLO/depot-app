import { Produit } from '../../core/catalogue/catalogue.models';

export interface VisuelCatalogue { readonly url: string; readonly alternatif: string; }

export function cleImageCatalogue(produitId: string, url: string): string {
  return `${produitId}\n${url}`;
}

export function selectionnerImageCatalogue(
  produit: Produit, baseApi: string, baseDocument: string,
  indisponibles: ReadonlySet<string> = new Set<string>(),
): VisuelCatalogue | null {
  const images = [...produit.images].sort((a, b) =>
    Number(b.est_principale) - Number(a.est_principale) || a.ordre_affichage - b.ordre_affichage,
  );
  for (const image of images) {
    const chemin = image.image.trim();
    if (!chemin) continue;
    try {
      const origine = new URL(baseApi, baseDocument).origin;
      let url = new URL(chemin, `${origine}/`);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;

      if (
        baseApi.startsWith('/') && !baseApi.startsWith('//') &&
        ['127.0.0.1', 'localhost'].includes(url.hostname) &&
        url.port === '8000' && url.pathname.startsWith('/media/')
      ) {
        url = new URL(url.pathname + url.search + url.hash, `${origine}/`);
      }
      if (indisponibles.has(cleImageCatalogue(produit.id, url.href))) continue;
      return { url: url.href, alternatif: image.texte_alternatif.trim() || produit.nom };
    } catch { continue; }
  }
  return null;
}

import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import { Categorie, Produit } from '../../core/catalogue/catalogue.models';
import { API_BASE_URL } from '../../core/config/api.config';
import {
  TailleImageCatalogue,
  VisuelCatalogue,
  cleImageCatalogue,
  selectionnerImageCatalogue,
} from './catalogue.images';

const DELAI_NOUVEL_ESSAI_MS = 10000;
const ESSAIS_MAX = 3;

@Injectable({ providedIn: 'root' })
export class VisuelsProduit {
  private readonly baseApi = inject(API_BASE_URL);
  private readonly document = inject(DOCUMENT);
  private readonly indisponibles = signal<ReadonlySet<string>>(new Set<string>());
  private readonly essais = new Map<string, number>();

  produit(produit: Produit): VisuelCatalogue | null {
    return selectionnerImageCatalogue(
      produit, this.baseApi, this.document.baseURI, this.indisponibles(),
    );
  }

  miniature(produit: Produit): VisuelCatalogue | null {
    return selectionnerImageCatalogue(
      produit, this.baseApi, this.document.baseURI, this.indisponibles(), 'miniature',
    );
  }

  toutes(produit: Produit, taille: TailleImageCatalogue = 'original'): VisuelCatalogue[] {
    const images = [...produit.images].sort((a, b) =>
      Number(b.est_principale) - Number(a.est_principale) || a.ordre_affichage - b.ordre_affichage,
    );
    const visuels: VisuelCatalogue[] = [];
    for (const image of images) {
      const visuel = selectionnerImageCatalogue(
        { ...produit, images: [image] },
        this.baseApi, this.document.baseURI, this.indisponibles(), taille,
      );
      if (visuel) {
        visuels.push(visuel);
      }
    }
    return visuels;
  }

  categorie(categorie: Categorie): VisuelCatalogue | null {
    if (!categorie.image) {
      return null;
    }
    const pseudo = {
      id: 'categorie-' + categorie.id,
      nom: categorie.nom,
      images: [{
        id: categorie.id,
        image: categorie.image,
        texte_alternatif: categorie.nom,
        ordre_affichage: 0,
        est_principale: true,
      }],
    } as unknown as Produit;
    return selectionnerImageCatalogue(
      pseudo, this.baseApi, this.document.baseURI, this.indisponibles(),
    );
  }

  signalerErreur(identifiant: string, url: string): void {
    const cle = cleImageCatalogue(identifiant, url);
    if (this.indisponibles().has(cle)) {
      return;
    }
    this.indisponibles.update((courantes) => new Set([...courantes, cle]));
    const deja = this.essais.get(cle) ?? 0;
    if (deja >= ESSAIS_MAX) {
      return;
    }
    this.essais.set(cle, deja + 1);
    setTimeout(() => {
      this.indisponibles.update((courantes) => {
        const suivantes = new Set(courantes);
        suivantes.delete(cle);
        return suivantes;
      });
    }, DELAI_NOUVEL_ESSAI_MS);
  }
}

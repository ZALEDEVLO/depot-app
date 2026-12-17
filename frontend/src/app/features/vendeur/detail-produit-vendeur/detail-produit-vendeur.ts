import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, distinctUntilChanged, finalize, map } from 'rxjs';
import { messageErreurCatalogueVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.erreurs';
import { ProduitVendeur } from '../../../core/catalogue-vendeur/catalogue-vendeur.models';
import { CatalogueVendeurService } from '../../../core/catalogue-vendeur/catalogue-vendeur.service';
import { ImagesProduitVendeur } from '../images-produit-vendeur/images-produit-vendeur';
import { StockProduitVendeur } from '../stock-produit-vendeur/stock-produit-vendeur';
import { PublicationProduitVendeur } from '../publication-produit-vendeur/publication-produit-vendeur';
import { PromotionProduitVendeur } from '../promotion-produit-vendeur/promotion-produit-vendeur';

@Component({
  selector: 'app-detail-produit-vendeur',
  imports: [PromotionProduitVendeur, DatePipe, RouterLink, ImagesProduitVendeur, StockProduitVendeur, PublicationProduitVendeur],
  templateUrl: './detail-produit-vendeur.html',
  styleUrl: './detail-produit-vendeur.scss',
})
export class DetailProduitVendeur {
  private readonly service = inject(CatalogueVendeurService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private produitId: string | null = null;
  private lecture?: Subscription;
  readonly produit = signal<ProduitVendeur | null>(null);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly identifiantValide = signal(false);

  constructor() {
    this.route.paramMap.pipe(
      map((parametres) => parametres.get('id')),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((id) => {
      this.lecture?.unsubscribe();
      this.produitId = null;
      this.produit.set(null);
      this.chargement.set(false);
      this.erreur.set('');
      this.identifiantValide.set(false);
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (id === null || !uuid.test(id)) {
        this.erreur.set('L’identifiant du produit est invalide.');
        return;
      }
      this.produitId = id;
      this.identifiantValide.set(true);
      this.actualiser();
    });
  }

  actualiser(): void {
    const id = this.produitId;
    if (id === null || this.chargement()) return;
    this.chargement.set(true);
    this.erreur.set('');
    this.produit.set(null);
    this.lecture = this.service.obtenirProduit(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.produitId === id) this.chargement.set(false);
      }),
    ).subscribe({
      next: (produit) => { if (this.produitId === id) this.produit.set(produit); },
      error: (erreur: unknown) => {
        if (this.produitId === id) this.erreur.set(messageErreurCatalogueVendeur(erreur));
      },
    });
  }

  readonly photoErreurUrl = signal<string | null>(null);
  readonly photoPrincipale = computed(() => {
    const images = this.produit()?.images ?? [];
    return images.find((image) => image.est_principale && image.image)
      ?? images.find((image) => Boolean(image.image))
      ?? null;
  });

}

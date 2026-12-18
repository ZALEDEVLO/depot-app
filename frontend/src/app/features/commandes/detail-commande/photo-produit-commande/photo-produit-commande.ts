import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, Input, OnChanges, SimpleChanges, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { Produit } from '../../../../core/catalogue/catalogue.models';
import { CatalogueService } from '../../../../core/catalogue/catalogue.service';
import { API_BASE_URL } from '../../../../core/config/api.config';
import { cleImageCatalogue, selectionnerImageCatalogue } from '../../../catalogue/catalogue.images';

@Component({
  selector: 'app-photo-produit-commande',
  templateUrl: './photo-produit-commande.html',
  styleUrl: './photo-produit-commande.scss',
})
export class PhotoProduitCommande implements OnChanges {
  private readonly catalogue = inject(CatalogueService);
  private readonly api = inject(API_BASE_URL);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly produit = signal<Produit | null>(null);
  private readonly echecs = signal<ReadonlySet<string>>(new Set<string>());
  private lecture?: Subscription;
  private idCourant = '';

  @Input({ required: true }) produitId = '';
  @Input({ required: true }) nomProduit = '';

  readonly visuel = computed(() => {
    const produit = this.produit();
    return produit ? selectionnerImageCatalogue(produit, this.api, this.document.baseURI, this.echecs(), 'miniature') : null;
  });

  ngOnChanges(changements: SimpleChanges): void {
    if (!changements['produitId']) return;
    this.lecture?.unsubscribe();
    const id = this.produitId.trim();
    this.idCourant = id;
    this.produit.set(null);
    this.echecs.set(new Set<string>());
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
    this.lecture = this.catalogue.obtenirProduit(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (produit) => {
        if (this.idCourant === id) this.produit.set(produit.id === id ? produit : null);
      },
      error: () => { if (this.idCourant === id) this.produit.set(null); },
    });
  }

  imageEnErreur(url: string): void {
    const cle = cleImageCatalogue(this.idCourant, url);
    if (!this.echecs().has(cle)) this.echecs.update((courants) => new Set([...courants, cle]));
  }
}

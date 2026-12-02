import { Injectable, inject, signal } from '@angular/core';

import { Panier } from './panier.models';
import { PanierService } from './panier.service';

@Injectable({ providedIn: 'root' })
export class CompteurPanierService {
  private readonly panier = inject(PanierService);

  readonly produitsDistincts = signal(0);

  charger(): void {
    this.panier.consulter().subscribe({
      next: (reponse) => this.appliquer(reponse),
      error: () => undefined,
    });
  }

  appliquer(reponse: Panier): void {
    this.produitsDistincts.set(reponse.nombre_lignes);
  }
}

import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';

import {
  Subscription,
  distinctUntilChanged,
  finalize,
  map,
} from 'rxjs';

import {
  messageErreurClientsVendeur,
} from '../../../core/clients-vendeur/clients-vendeur.erreurs';
import {
  ClientVendeur,
} from '../../../core/clients-vendeur/clients-vendeur.models';
import {
  ClientsVendeurService,
} from '../../../core/clients-vendeur/clients-vendeur.service';

@Component({
  selector: 'app-detail-client-vendeur',
  imports: [
    DatePipe,
    RouterLink,
  ],
  templateUrl: './detail-client-vendeur.html',
  styleUrl: './detail-client-vendeur.scss',
})
export class DetailClientVendeur {
  private readonly service = inject(ClientsVendeurService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private clientId: string | null = null;
  private lecture?: Subscription;

  readonly client = signal<ClientVendeur | null>(null);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly identifiantValide = signal(false);

  constructor() {
    this.route.paramMap
      .pipe(
        map((parametres) => parametres.get('id')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => {
        this.lecture?.unsubscribe();

        this.clientId = null;
        this.client.set(null);
        this.chargement.set(false);
        this.erreur.set('');
        this.identifiantValide.set(false);

        const uuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (id === null || !uuid.test(id)) {
          this.erreur.set('L’identifiant du client est invalide.');
          return;
        }

        this.clientId = id;
        this.identifiantValide.set(true);
        this.actualiser();
      });
  }

  actualiser(): void {
    const id = this.clientId;

    if (id === null || this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set('');
    this.client.set(null);

    this.lecture = this.service
      .obtenir(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (this.clientId === id) {
            this.chargement.set(false);
          }
        }),
      )
      .subscribe({
        next: (client) => {
          if (this.clientId === id) {
            this.client.set(client);
          }
        },
        error: (erreur: unknown) => {
          if (this.clientId === id) {
            this.erreur.set(
              messageErreurClientsVendeur(erreur),
            );
          }
        },
      });
  }
}

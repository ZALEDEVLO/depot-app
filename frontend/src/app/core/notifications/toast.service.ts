import { Injectable, signal } from '@angular/core';

export interface MessageToast {
  readonly id: number;
  readonly texte: string;
  readonly type: 'succes' | 'erreur';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private minuteur?: ReturnType<typeof setTimeout>;
  private compteur = 0;

  readonly message = signal<MessageToast | null>(null);

  afficher(texte: string, type: 'succes' | 'erreur' = 'succes', dureeMs = 2500): void {
    clearTimeout(this.minuteur);
    this.message.set({ id: ++this.compteur, texte, type });
    this.minuteur = setTimeout(() => this.message.set(null), dureeMs);
  }

  fermer(): void {
    clearTimeout(this.minuteur);
    this.message.set(null);
  }
}
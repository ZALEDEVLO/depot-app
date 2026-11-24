import { Component, DestroyRef, inject, signal } from '@angular/core';

@Component({
  selector: 'app-demarrage-application',
  templateUrl: './demarrage-application.html',
  styleUrl: './demarrage-application.scss',
})
export class DemarrageApplication {
  readonly attenteLongue = signal(false);
  constructor() {
    const timer = setTimeout(() => this.attenteLongue.set(true), 12000);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
  reessayer(): void { window.location.reload(); }
}

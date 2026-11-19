import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  it('crée le composant principal', () => {
    const fixture = TestBed.createComponent(App);

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('affiche le titre et la zone de navigation', async () => {
    const fixture = TestBed.createComponent(App);

    await fixture.whenStable();

    const element =
      fixture.nativeElement as HTMLElement;

    expect(
      element.querySelector('h1')?.textContent,
    ).toBe('Mon compte');

    expect(
      element.querySelector('router-outlet'),
    ).not.toBeNull();

    expect(element.textContent).not.toContain(
      'Voir le catalogue',
    );
  });
});

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { MiseAJourAndroid } from './mise-a-jour-android';
import { versionPlusRecente } from './mise-a-jour-android.version';

describe('versionPlusRecente', () => {
  it('détecte une version plus récente', () => {
    expect(versionPlusRecente('1.0.7', '1.0.6')).toBe(true);
    expect(versionPlusRecente('1.1.0', '1.0.9')).toBe(true);
    expect(versionPlusRecente('2.0', '1.9.9')).toBe(true);
    expect(versionPlusRecente('1.0.10', '1.0.9')).toBe(true);
  });

  it('ignore une version identique ou plus ancienne', () => {
    expect(versionPlusRecente('1.0.6', '1.0.6')).toBe(false);
    expect(versionPlusRecente('1.0.5', '1.0.6')).toBe(false);
    expect(versionPlusRecente('1.0', '1.0.0')).toBe(false);
  });

  it('refuse les versions illisibles', () => {
    expect(versionPlusRecente('abc', '1.0.6')).toBe(false);
    expect(versionPlusRecente('1.0.7', '')).toBe(false);
  });
});

describe('MiseAJourAndroid dans un navigateur', () => {
  it('n’affiche rien et ne contacte pas le serveur', () => {
    TestBed.configureTestingModule({ imports: [MiseAJourAndroid] });
    const fixture = TestBed.createComponent(MiseAJourAndroid);
    fixture.detectChanges();
    expect(fixture.componentInstance.natif).toBe(false);
    expect(fixture.nativeElement.querySelector('.mise-a-jour')).toBeNull();
  });
});

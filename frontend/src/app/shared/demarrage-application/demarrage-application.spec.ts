import { TestBed } from '@angular/core/testing';
import { DemarrageApplication } from './demarrage-application';

describe('Écran de démarrage de l’application', () => {
  it('reprend l’icône validée et le nom sans monogramme provisoire', async () => {
    await TestBed.configureTestingModule({ imports: [DemarrageApplication] }).compileComponents();
    const fixture = TestBed.createComponent(DemarrageApplication); await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')?.getAttribute('src')).toBe('icons/nafore-diama-logo.png');
    expect(element.textContent).toContain('NAFORE DIAMA');
    expect(element.textContent).toContain('BUSINESS');
    expect(element.textContent).toContain('Votre dépôt au quotidien');
    expect(element.textContent).toContain('Chargement…');
    expect(element.querySelector('button')).toBeNull();
    fixture.destroy();
  });
  it('propose une reprise si le démarrage tarde', async () => {
    await TestBed.configureTestingModule({ imports: [DemarrageApplication] }).compileComponents();
    const fixture = TestBed.createComponent(DemarrageApplication);
    fixture.componentInstance.attenteLongue.set(true); await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('La connexion prend plus de temps');
    expect(element.querySelector('button')?.textContent).toBe('Réessayer');
    fixture.destroy();
  });
});

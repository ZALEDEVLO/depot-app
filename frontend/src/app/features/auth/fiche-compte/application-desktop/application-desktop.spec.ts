import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Subject, of, throwError } from 'rxjs';
import { ApplicationDesktop } from './application-desktop';
import { ApplicationDesktopService, VersionDesktop } from '../../../../core/auth/application-desktop.service';

const diffusion: VersionDesktop = { disponible: true, version: '1.0.0', taille_octets: 2,
  plateforme: 'windows', architecture: 'x64', signature_verifiee: true };

describe('Carte Windows NAFORE DIAMA', () => {
  let api: { consulter: ReturnType<typeof vi.fn>; telecharger: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    api = { consulter: vi.fn().mockReturnValue(of({ disponible: false })),
      telecharger: vi.fn().mockReturnValue(of(new Blob(['MZ']))) };
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/156.0');
  });
  afterEach(() => vi.restoreAllMocks());
  async function creer(natif = false) {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(natif);
    await TestBed.configureTestingModule({ imports: [ApplicationDesktop],
      providers: [{ provide: ApplicationDesktopService, useValue: api }] }).compileComponents();
    const fixture = TestBed.createComponent(ApplicationDesktop);
    await fixture.whenStable();
    return fixture;
  }
  it('affiche le nom et le bouton Windows sans nom commercial vendeur', async () => {
    const f = await creer();
    expect(f.nativeElement.textContent).toContain('NAFORE DIAMA');
    expect(f.nativeElement.textContent).toContain('Application de bureau');
    expect(f.nativeElement.textContent).toContain('Télécharger pour Windows');
    expect(f.nativeElement.querySelector('img')?.getAttribute('src')).toBe('icons/nafore-diama-logo.png');
  });
  it('ne permet pas de telecharger sans publication', async () => {
    const f = await creer();
    expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(true);
    f.componentInstance.telecharger();
    expect(api.telecharger).not.toHaveBeenCalled();
  });
  it('active le bouton pour une diffusion valide', async () => {
    api.consulter.mockReturnValue(of(diffusion));
    const f = await creer();
    expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(false);
  });
  it('refuse les metadonnees sans validation de signature', async () => {
    api.consulter.mockReturnValue(of({ ...diffusion, signature_verifiee: false }));
    const f = await creer();
    expect(f.componentInstance.disponible()).toBe(false);
  });
  it('refuse une architecture non proposee', async () => {
    api.consulter.mockReturnValue(of({ ...diffusion, architecture: 'arm64' }));
    const f = await creer();
    expect(f.componentInstance.disponible()).toBe(false);
  });
  it('refuse une version susceptible de fabriquer un chemin', async () => {
    api.consulter.mockReturnValue(of({ ...diffusion, version: '../../secret' }));
    const f = await creer();
    expect(f.componentInstance.disponible()).toBe(false);
  });
  it('masque la carte native sans requete', async () => {
    const f = await creer(true);
    expect(f.nativeElement.querySelector('section')).toBeNull();
    expect(api.consulter).not.toHaveBeenCalled();
  });
  it('indique que l’application est deja ouverte dans Electron sans telechargement', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Electron/45.4.1');
    const f = await creer();
    expect(f.nativeElement.textContent).toContain('Vous utilisez déjà');
    expect(f.nativeElement.querySelector('.telecharger')).toBeNull();
    expect(api.consulter).not.toHaveBeenCalled();
  });
  it('attend la verification serveur', async () => {
    const attente = new Subject<VersionDesktop>();
    api.consulter.mockReturnValue(attente);
    const f = await creer();
    expect(f.componentInstance.chargement()).toBe(true);
    expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(true);
    attente.next({ disponible: false }); attente.complete();
  });
  it('permet de verifier a nouveau apres une erreur', async () => {
    api.consulter.mockReturnValue(throwError(() => new Error('reseau')));
    const f = await creer();
    expect(f.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    api.consulter.mockReturnValue(of({ disponible: false }));
    f.componentInstance.charger(); await f.whenStable();
    expect(f.componentInstance.erreur()).toBe('');
  });
  it('bloque les doubles clics et gere une erreur de telechargement', async () => {
    api.consulter.mockReturnValue(of(diffusion));
    const f = await creer();
    const attente = new Subject<Blob>(); api.telecharger.mockReturnValue(attente);
    f.componentInstance.telecharger(); f.componentInstance.telecharger();
    expect(api.telecharger).toHaveBeenCalledTimes(1);
    attente.error(new Error('reseau'));
    expect(f.componentInstance.telechargement()).toBe(false);
    expect(f.componentInstance.erreur()).toContain('échoué');
  });
  it('refuse un fichier vide', async () => {
    api.consulter.mockReturnValue(of(diffusion));
    api.telecharger.mockReturnValue(of(new Blob([])));
    const f = await creer(); f.componentInstance.telecharger();
    expect(f.componentInstance.erreur()).toContain('vide');
  });
  it('refuse une taille differente du manifeste', async () => {
    api.consulter.mockReturnValue(of(diffusion));
    api.telecharger.mockReturnValue(of(new Blob(['trop long'])));
    const f = await creer(); f.componentInstance.telecharger();
    expect(f.componentInstance.erreur()).toContain('taille');
  });
  it('formate la taille en Mo', async () => {
    api.consulter.mockReturnValue(of({ ...diffusion, taille_octets: 2097152 }));
    const f = await creer(); expect(f.componentInstance.taille()).toBe('2,0 Mo');
  });
});

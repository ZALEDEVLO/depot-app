import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Subject, of, throwError } from 'rxjs';
import { ApplicationMobile } from './application-mobile';
import { ApplicationAndroidService, VersionAndroid } from '../../../../core/auth/application-android.service';

describe('Carte de téléchargement Android conforme à la maquette', () => {
  let api: { consulter: ReturnType<typeof vi.fn>; telecharger: ReturnType<typeof vi.fn> };
  beforeEach(() => { api = { consulter: vi.fn().mockReturnValue(of({ disponible:false })), telecharger:vi.fn().mockReturnValue(of(new Blob(['APK']))) }; });
  afterEach(() => vi.restoreAllMocks());
  async function creer(natif=false) {
    vi.spyOn(Capacitor,'isNativePlatform').mockReturnValue(natif);
    await TestBed.configureTestingModule({ imports:[ApplicationMobile], providers:[{provide:ApplicationAndroidService,useValue:api}] }).compileComponents();
    const fixture=TestBed.createComponent(ApplicationMobile); await fixture.whenStable(); return fixture;
  }
  it('affiche le titre, l’icône et le libellé exact du téléchargement', async()=>{
    const f=await creer();const e=f.nativeElement as HTMLElement;
    expect(e.textContent).toContain('Application mobile'); expect(e.textContent).toContain('Télécharger l’application Android');
    expect(e.textContent).toContain('Fichier APK — Android uniquement'); expect(e.querySelector('img')?.getAttribute('src')).toBe('icons/nafore-diama-logo.png');
  });
  it('désactive le bouton tant qu’aucun APK réel n’est publié', async()=>{
    const f=await creer();expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(true);
    f.componentInstance.telecharger();expect(api.telecharger).not.toHaveBeenCalled();
  });
  it('active le téléchargement uniquement après disponibilité serveur', async()=>{
    api.consulter.mockReturnValue(of({disponible:true,version:'1.2',taille_octets:2097152}));const f=await creer();
    expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(false);expect(f.componentInstance.taille()).toBe('2,0 Mo');
  });
  it('masque la carte dans l’application native sans demande réseau', async()=>{
    const f=await creer(true);expect(f.nativeElement.querySelector('section')).toBeNull();expect(api.consulter).not.toHaveBeenCalled();
  });
  it('garde le bouton désactivé pendant la vérification', async()=>{
    const attente=new Subject<VersionAndroid>();api.consulter.mockReturnValue(attente);const f=await creer();
    expect(f.componentInstance.chargement()).toBe(true);expect((f.nativeElement.querySelector('.telecharger') as HTMLButtonElement).disabled).toBe(true);attente.next({disponible:false});attente.complete();
  });
  it('propose de réessayer sans inventer de lien après erreur', async()=>{
    api.consulter.mockReturnValue(throwError(()=>new Error('réseau')));const f=await creer();expect(f.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    api.consulter.mockReturnValue(of({disponible:false}));f.componentInstance.charger();await f.whenStable();expect(f.componentInstance.erreur()).toBe('');
  });
  it('ne lance pas deux téléchargements simultanés et affiche l’erreur', async()=>{
    api.consulter.mockReturnValue(of({disponible:true,version:'1'}));const f=await creer();const attente=new Subject<Blob>();api.telecharger.mockReturnValue(attente);
    f.componentInstance.telecharger();f.componentInstance.telecharger();expect(api.telecharger).toHaveBeenCalledTimes(1);
    attente.error(new Error('réseau'));expect(f.componentInstance.erreur()).toContain('échoué');expect(f.componentInstance.telechargement()).toBe(false);
  });
  it('refuse un téléchargement vide', async()=>{
    api.consulter.mockReturnValue(of({disponible:true,version:'1'}));api.telecharger.mockReturnValue(of(new Blob([])));const f=await creer();
    f.componentInstance.telecharger();expect(f.componentInstance.erreur()).toContain('vide');
  });
});

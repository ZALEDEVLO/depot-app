import { ApplicationDesktopService } from '../../../core/auth/application-desktop.service';
import { of as versionDesktopIndisponible } from 'rxjs';

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { API_BASE_URL } from '../../../core/config/api.config';
import { Connexion } from './connexion';

describe('Destination après connexion réussie', () => {
  let http: HttpTestingController;
  let naviguer: ReturnType<typeof vi.fn>;
  let retour: string | null;
  beforeEach(async () => {
    retour = null; naviguer = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({ imports: [Connexion], providers: [provideHttpClient(), provideHttpClientTesting(),
      {
        provide: ApplicationDesktopService,
        useValue: {
          consulter: () => versionDesktopIndisponible({ disponible: false }),
          telecharger: () => {
            throw new Error('Telechargement hors perimetre du test de connexion.');
          },
        },
      },
      { provide: API_BASE_URL, useValue: '/api' }, { provide: Router, useValue: { navigateByUrl: naviguer } },
      { provide: ActivatedRoute, useValue: { get snapshot() { return { queryParamMap: convertToParamMap(retour ? { retour } : {}) }; } } },
    ] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  async function connecter(role: 'VENDEUR' | 'CLIENT'): Promise<void> {
    const fixture = TestBed.createComponent(Connexion); await fixture.whenStable();
    fixture.componentInstance.choisirMode('email');
    fixture.componentInstance.formulaire.patchValue({ email: 'compte@example.com', mot_de_passe: 'Secret!42' });
    fixture.componentInstance.connecter();
    http.expectOne({ method: 'GET', url: '/api/comptes/session-web/' }).flush({ csrf: 'csrf' });
    const utilisateur = { id: 'compte', nom: 'Compte', email: 'compte@example.com', role };
    http.expectOne({ method: 'POST', url: '/api/comptes/session-web/' }).flush({ access: 'access', csrf: 'csrf', utilisateur });
    await fixture.whenStable();
    http.expectOne('/api/comptes/profil/').flush({ ...utilisateur, telephone: '771234567', adresse: 'Dakar', depot: { nom_depot: 'Entreprise' } });
    await fixture.whenStable();
    if (role === 'CLIENT') {
      http.expectOne('/api/comptes/identite-depot/').flush({ id: utilisateur.id, role, depot: { nom_depot: 'Entreprise', telephone: '770000001', adresse: 'Dakar' } });
      await fixture.whenStable();
    }
    if (role === 'CLIENT') { http.expectOne('/api/comptes/application-android/').flush({ disponible: false }); await fixture.whenStable(); }
  }
  it('ouvre le tableau de bord après connexion vendeur', async () => {
    await connecter('VENDEUR'); expect(naviguer).toHaveBeenCalledWith('/vendeur/tableau-de-bord', { replaceUrl: true });
  });
  it('reprend la commande vendeur explicitement demandée', async () => {
    retour = '/vendeur/commandes/abc'; await connecter('VENDEUR'); expect(naviguer).toHaveBeenCalledWith(retour, { replaceUrl: true });
  });
  it('garde le client sur sa fiche sans destination particulière', async () => {
    await connecter('CLIENT'); expect(naviguer).not.toHaveBeenCalled();
  });
  it('reprend le panier après connexion client si demandé', async () => {
    retour = '/panier'; await connecter('CLIENT'); expect(naviguer).toHaveBeenCalledWith('/panier', { replaceUrl: true });
  });
});

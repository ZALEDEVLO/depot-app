import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { CommandesVendeurService } from './commandes-vendeur.service';

describe('Parcours complémentaire du service commandes vendeur', () => {
  let service: CommandesVendeurService;
  let http: HttpTestingController;
  const id = '11111111-1111-4111-8111-111111111111';
  const url = `/api/vendeur/commandes/${id}/`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' }] });
    service = TestBed.inject(CommandesVendeurService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('annule par POST en envoyant seulement le motif', async () => {
    const resultat = firstValueFrom(service.annuler(id, 'Demande du client.'));
    const requete = http.expectOne(`${url}annuler/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({ motif: 'Demande du client.' });
    requete.flush({ id, statut: 'ANNULEE' });
    expect((await resultat).statut).toBe('ANNULEE');
  });
  it('commence la préparation avec un objet vide', async () => {
    const resultat = firstValueFrom(service.commencerPreparation(id));
    const requete = http.expectOne(`${url}preparer/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id, statut: 'EN_PREPARATION' });
    await resultat;
  });
  it('marque prête sur la bonne route', async () => {
    const resultat = firstValueFrom(service.marquerPrete(id));
    const requete = http.expectOne(`${url}prete/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id, statut: 'PRETE' });
    await resultat;
  });
  it('termine le retrait sur la bonne route', async () => {
    const resultat = firstValueFrom(service.terminerRetrait(id));
    const requete = http.expectOne(`${url}terminer/`);
    expect(requete.request.method).toBe('POST');
    expect(requete.request.body).toEqual({});
    requete.flush({ id, statut: 'TERMINEE' });
    await resultat;
  });
  it('transmet un refus lié au mode de réception', async () => {
    const resultat = firstValueFrom(service.commencerPreparation(id));
    const refus = expect(resultat).rejects.toMatchObject({ status: 400 });
    http.expectOne(`${url}preparer/`).flush({ mode_reception: ['Retrait au dépôt uniquement.'] },
      { status: 400, statusText: 'Bad Request' });
    await refus;
  });
  it('ne répète pas une annulation après une erreur réseau', async () => {
    const resultat = firstValueFrom(service.annuler(id, 'Test'));
    const refus = expect(resultat).rejects.toMatchObject({ status: 0 });
    http.expectOne(`${url}annuler/`).error(new ProgressEvent('error'));
    await refus;
    http.expectNone(`${url}annuler/`);
  });
});

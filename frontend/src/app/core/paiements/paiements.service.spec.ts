import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PaiementsService } from './paiements.service';

const ID = '11111111-1111-4111-8111-111111111111';

describe('PaiementsService', () => {
  let service: PaiementsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(PaiementsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('demarre le paiement par un POST', () => {
    let statut = '';

    service.payer(ID).subscribe((paiement) => {
      statut = paiement.statut;
    });

    const requete = http.expectOne((r) =>
      r.url.endsWith(`/paiements/commandes/${ID}/payer/`),
    );

    expect(requete.request.method).toBe('POST');

    requete.flush({
      id: 'p1',
      statut: 'EN_ATTENTE',
      montant: 15000,
      devise: 'XOF',
      url_paiement: 'https://app.paydunya.com/sandbox-checkout/invoice/test_abc',
      cree_le: '2026-12-17T15:00:00Z',
      paye_le: null,
    });

    expect(statut).toBe('EN_ATTENTE');
  });

  it('lit le statut par un GET', () => {
    let recu: unknown = 'rien';

    service.statut(ID).subscribe((reponse) => {
      recu = reponse.paiement;
    });

    const requete = http.expectOne((r) =>
      r.url.endsWith(`/paiements/commandes/${ID}/statut/`),
    );

    expect(requete.request.method).toBe('GET');

    requete.flush({ commande: 'CMD-1', paiement: null });

    expect(recu).toBeNull();
  });

  it('enregistre un encaissement en especes par un POST vendeur', () => {
    service.encaisserEspeces(ID).subscribe();

    const requete = http.expectOne((r) =>
      r.url.endsWith(`/paiements/vendeur/commandes/${ID}/encaisser/`),
    );

    expect(requete.request.method).toBe('POST');

    requete.flush({});
  });
});

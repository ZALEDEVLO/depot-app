import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { CommandesVendeurService } from '../../../core/commandes-vendeur/commandes-vendeur.service';
import { CommandesRecues } from './commandes-recues';

describe('Ouverture des commandes depuis le tableau de bord', () => {
  let lister: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    lister = vi.fn().mockReturnValue(of({ count: 0, next: null, previous: null, results: [] }));
    await TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'vendeur/commandes', component: CommandesRecues }]),
      { provide: CommandesVendeurService, useValue: { lister } },
    ] }).compileComponents();
  });
  it('applique le filtre EN_ATTENTE dès la première lecture', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/vendeur/commandes?statut=EN_ATTENTE', CommandesRecues);
    expect(page.filtre.value).toBe('EN_ATTENTE'); expect(page.statutApplique()).toBe('EN_ATTENTE');
    expect(lister).toHaveBeenCalledTimes(1); expect(lister).toHaveBeenCalledWith({ page: 1, page_size: 10, statut: 'EN_ATTENTE' });
  });
  it('ne change pas la liste normale sans paramètre', async () => {
    const harness = await RouterTestingHarness.create(); await harness.navigateByUrl('/vendeur/commandes', CommandesRecues);
    expect(lister).toHaveBeenCalledWith({ page: 1, page_size: 10 });
  });
  it('ignore un statut inconnu dans l’URL', async () => {
    const harness = await RouterTestingHarness.create(); await harness.navigateByUrl('/vendeur/commandes?statut=INCONNU', CommandesRecues);
    expect(lister).toHaveBeenCalledWith({ page: 1, page_size: 10 });
  });
});

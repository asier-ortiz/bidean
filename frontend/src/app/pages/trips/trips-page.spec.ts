import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideServiceWorker } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import { TripsPage } from './trips-page';

describe('TripsPage', () => {
  function open(query: Record<string, string | string[]>) {
    const params = convertToParamMap(query);
    TestBed.configureTestingModule({
      imports: [TripsPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        provideServiceWorker('ngsw-worker.js', { enabled: false }),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(params), snapshot: { queryParamMap: params } },
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(TripsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/incidents/active?includeUpcoming=true')
      .flush({ type: 'FeatureCollection', features: [] });
    return fixture;
  }

  beforeEach(() => localStorage.clear());

  it('invites to create a first trip', async () => {
    const fixture = open({});
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Aún no tienes trayectos');
  });

  it('opens a shared trip and saves it in this browser', async () => {
    const fixture = open({ n: 'Casa → trabajo', r: ['AP-68:0-20', 'A-8'] });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.shared h3')?.textContent?.trim()).toBe('Casa → trabajo');
    expect(page.querySelector('.shared .status')?.textContent).toContain('Nada en tu camino');

    page.querySelector<HTMLButtonElement>('.shared .button')!.click();
    await fixture.whenStable();

    const stored = JSON.parse(localStorage.getItem('bidean.trips')!);
    expect(stored.trips).toHaveLength(1);
    expect(stored.trips[0].legs).toEqual([
      { road: 'AP-68', from: 0, to: 20 },
      { road: 'A-8', from: null, to: null },
    ]);
  });

  it('removes a trip and puts it back on undo', async () => {
    localStorage.setItem(
      'bidean.trips',
      JSON.stringify({
        version: 1,
        trips: [
          { id: 'a', name: 'Bilbao → Gasteiz', legs: [{ road: 'AP-68', from: null, to: null }] },
        ],
      }),
    );
    const fixture = open({});
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    page.querySelector<HTMLButtonElement>('.danger')!.click();
    await fixture.whenStable();
    expect(page.querySelectorAll('bd-trip-card')).toHaveLength(0);

    page.querySelector<HTMLButtonElement>('.undo button')!.click();
    await fixture.whenStable();
    expect(page.querySelector('bd-trip-card h3')?.textContent?.trim()).toBe('Bilbao → Gasteiz');
  });
});

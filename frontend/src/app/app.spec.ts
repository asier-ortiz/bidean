import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from './api/api-configuration';
import { App } from './app';
import { LiveUpdates } from './core/live';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
  });

  /** The live notices load the incidents, to know which are on the roads the visitor follows. */
  function flushIncidents(http: HttpTestingController): void {
    http
      .expectOne('/api/v1/incidents/active?includeUpcoming=true')
      .flush({ type: 'FeatureCollection', features: [] });
  }

  it('credits the data sources and says how fresh they are', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: new Date().toISOString(),
        publishedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        lastFailureAt: null,
        consecutiveFailures: 0,
        stale: false,
      },
    ]);
    TestBed.inject(LiveUpdates).status.set('live');
    await fixture.whenStable();
    const footer = (fixture.nativeElement as HTMLElement).querySelector('footer')!;

    expect(footer.textContent).toContain('Open Data Euskadi');
    expect(footer.textContent).toContain('Tráfico actualizado hace 5 min');
    // Published minutes ago: live, as the badge says.
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.live')!;
    expect(badge.getAttribute('data-status')).toBe('live');
    expect(badge.textContent).toContain('En directo');
  });

  it('warns when the traffic feed has gone quiet', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: null,
        publishedAt: null,
        lastFailureAt: null,
        consecutiveFailures: 3,
        stale: true,
      },
    ]);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.stale')?.textContent).toContain(
      'no responde',
    );
  });

  it('greys the live badge while the official source publishes nothing new', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    // Connected to Bidean, but the source has said nothing for hours: not live, and said so.
    TestBed.inject(LiveUpdates).status.set('live');
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: new Date().toISOString(),
        publishedAt: new Date(Date.now() - 23 * 3600_000).toISOString(),
        lastFailureAt: null,
        consecutiveFailures: 0,
        stale: true,
        silent: true,
      },
    ]);
    await fixture.whenStable();
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.live')!;

    expect(badge.getAttribute('data-status')).toBe('stale');
    expect(badge.getAttribute('title')).toBe('Sin datos nuevos de la fuente oficial');
    expect(badge.textContent).not.toContain('En directo');
  });
});

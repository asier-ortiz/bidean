import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../../api/api-configuration';
import { RoadHistory } from './road-history';

describe('RoadHistory', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
  });

  // The AP-8: eight incidents in the history's last year, and twenty-three in force today.
  it('says so when the history leaves the road out, and shows what Bidean has seen on it', async () => {
    const fixture = TestBed.createComponent(RoadHistory);
    fixture.componentRef.setInput('road', 'AP-8');
    fixture.componentRef.setInput('inHistory', false);
    fixture.componentRef.setInput('pastIncidents', 184);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url === '/api/v1/incidents/seen')
      .flush({
        since: '2026-12-13T00:25:18Z',
        incidents: 94,
        byType: { ACCIDENT: 6, BREAKDOWN: 32, ROADWORKS: 48, OBSTRUCTION: 4, CONGESTION: 4 },
      });
    http.expectOne((request) => request.url === '/api/v1/incidents/durations').flush([]);
    http.expectOne('/api/v1/history/coverage').flush({ firstDay: '2021-05-01', gaps: [] });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

    expect(text).toContain('apenas recoge esta carretera: 184 incidencias desde 2021');
    expect(text).toContain('Bidean guarda las que se publican en ella desde el 13 dic 2026');
    const tiles = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.tile')].map(
      (tile) => [...tile.children].map((part) => part.textContent?.trim()).join(' '),
    );
    expect(tiles).toEqual(['94 incidencias', '6 accidentes', '48 obras']);
    // Its eight incidents of the last year are not shown as the road's history.
    http.expectNone((request) => request.url.startsWith('/api/v1/history/roads'));
    http.verify();
  });
});

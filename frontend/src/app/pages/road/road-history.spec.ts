import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../../api/api-configuration';
import { SeenHour, SeenKm } from '../../api/models';
import { Now } from '../../core/now';
import { Chart } from '../../shared/chart';
import { RoadHistory } from './road-history';

/** ECharts draws nothing in the test DOM: what each chart is given is enough to check. */
@Component({ selector: 'bd-chart', template: '' })
class ChartStub {
  readonly options = input<unknown>();
  readonly label = input<string>();
  readonly refreshing = input(false);
}

describe('RoadHistory', () => {
  // Five days after Bidean began to watch the feed, in these tests.
  const now = signal(0);

  beforeEach(() => {
    now.set(Date.parse('2026-12-18T10:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: Now, useValue: { value: now } },
      ],
    }).overrideComponent(RoadHistory, {
      remove: { imports: [Chart] },
      add: { imports: [ChartStub] },
    });
  });

  /** A road the history leaves out, with Bidean's own record of it as given. */
  async function leftOut(kilometres: SeenKm[], hours: SeenHour[]) {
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
        kilometres,
        hours,
      });
    http.expectOne((request) => request.url === '/api/v1/incidents/durations').flush([]);
    http.expectOne('/api/v1/history/coverage').flush({ firstDay: '2021-05-01', gaps: [] });
    await fixture.whenStable();
    const section = fixture.nativeElement as HTMLElement;
    return { fixture, http, section, text: section.textContent?.replace(/\s+/g, ' ') ?? '' };
  }

  // The AP-8: eight incidents in the history's last year, and twenty-three in force today.
  it('says so when the history leaves the road out, and shows what Bidean has seen on it', async () => {
    // Few of them have begun so far, roadworks apart: too few to draw.
    const { http, section, text } = await leftOut(
      [{ km: 70, accidents: 1, breakdowns: 3, obstructions: 0, roadworks: 9, other: 0 }],
      [{ weekday: 5, hour: 18, count: 4 }],
    );

    expect(text).toContain(
      'El histórico oficial de la Dirección de Tráfico apenas incluye esta carretera. Estos datos son los que Bidean ha registrado desde el 13 dic 2026.',
    );
    const tiles = [...section.querySelectorAll('.tile')].map((tile) =>
      [...tile.children].map((part) => part.textContent?.trim()).join(' '),
    );
    expect(tiles).toEqual(['94 incidencias', '6 accidentes', '48 obras']);
    expect(text).toContain(
      'Aún hay pocas incidencias registradas para mostrar dónde y cuándo ocurren: 4 de las 30 necesarias.',
    );
    expect(section.querySelector('bd-chart')).toBeNull();
    // Its eight incidents of the last year are not shown as the road's history.
    http.expectNone((request) => request.url.startsWith('/api/v1/history/roads'));
    http.verify();
  });

  it('draws where from Bidean’s own record once it holds enough, and when after four weeks', async () => {
    const { fixture, http, section, text } = await leftOut(
      [
        { km: 70, accidents: 4, breakdowns: 10, obstructions: 1, roadworks: 9, other: 0 },
        { km: 104, accidents: 2, breakdowns: 12, obstructions: 0, roadworks: 3, other: 3 },
      ],
      [
        { weekday: 5, hour: 18, count: 20 },
        { weekday: 1, hour: 8, count: 12 },
      ],
    );

    const titles = () => [...section.querySelectorAll('h3')].map((title) => title.textContent);
    const rows = () =>
      [...section.querySelectorAll('tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent?.trim()).join(' '),
      );

    // Five days in, the record has seen no Saturday: where is drawn, when is not yet, and its card
    // says from which day it will be.
    expect(titles()).toEqual([
      'Dónde: incidencias por kilómetro',
      'Cuándo: día y hora',
      'Cuánto siguen publicadas',
    ]);
    expect(section.querySelectorAll('bd-chart')).toHaveLength(1);
    expect(text).toContain('Más accidentes en: km 70 (4), km 104 (2)');
    expect(text).not.toContain('Aún hay pocas incidencias');
    expect(text).toContain(
      'Disponible a partir del 10 ene 2027, cuando haya cuatro semanas de datos.',
    );
    // The table next to the chart carries the same record.
    expect(rows()).toEqual(['70 4 11', '104 2 15']);

    // Four weeks in, every weekday has been lived through four times. The months are the history's alone.
    now.set(Date.parse('2027-01-10T10:00:00Z'));
    await fixture.whenStable();
    expect(titles()).toEqual([
      'Dónde: incidencias por kilómetro',
      'Cuándo: día y hora',
      'Cuánto siguen publicadas',
    ]);
    expect(section.querySelectorAll('bd-chart')).toHaveLength(2);
    expect(section.textContent).not.toContain('Disponible a partir del');
    expect(rows()).toEqual(['70 4 11', '104 2 15', 'vie 18:00–19:00 20', 'lun 08:00–09:00 12']);
    http.expectNone((request) => request.url.startsWith('/api/v1/history/roads'));
    http.verify();
  });
});

import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/api-configuration';
import { WeatherWarning } from '../api/models';
import { WeatherWarnings } from './weather';

describe('WeatherWarnings', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
  });

  async function read(report: { readAt: string | null; warnings: WeatherWarning[] }) {
    const store = TestBed.inject(WeatherWarnings);
    TestBed.tick();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/weather/warnings').flush(report);
    await TestBed.inject(ApplicationRef).whenStable();
    return store;
  }

  it('gives the warnings as they come, and those of a province’s zones', async () => {
    const store = await read({
      readAt: '2026-12-18T07:30:00Z',
      warnings: [warning('BIZKAIA_INTERIOR', 'BIZKAIA'), warning('TRANSITION', 'ARABA')],
    });

    expect(store.all().map((each) => each.zone)).toEqual(['BIZKAIA_INTERIOR', 'TRANSITION']);
    expect(store.in('ARABA').map((each) => each.zone)).toEqual(['TRANSITION']);
    expect(store.in('GIPUZKOA')).toEqual([]);
    expect(store.in(null)).toEqual([]);
  });

  it('gives none while they are not known, whatever came with the answer', async () => {
    const store = await read({ readAt: null, warnings: [warning('BIZKAIA_INTERIOR', 'BIZKAIA')] });

    expect(store.all()).toEqual([]);
  });
});

function warning(
  zone: WeatherWarning['zone'],
  province: WeatherWarning['province'],
): WeatherWarning {
  return {
    id: zone,
    zone,
    province,
    day: '2026-12-18',
    severity: 'YELLOW',
    cause: 'SNOW',
    spanish: null,
    basque: null,
    issuedAt: '2026-12-18T06:00:00Z',
  };
}

import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/api-configuration';
import { WeatherWarning } from '../api/models';
import { WeatherWarnings, groupWarnings, warningHours, warningPlaces } from './weather';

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

describe('weather warnings', () => {
  it('makes one of the warnings that say the same of the same day, with every zone', () => {
    const groups = groupWarnings([
      { ...warning('BIZKAIA_COAST', 'BIZKAIA'), spanish: 'Aviso Amarillo por nieve.' },
      { ...warning('BIZKAIA_INTERIOR', 'BIZKAIA'), spanish: 'Aviso Amarillo por nieve.' },
      // Other words, another day or another level: another warning.
      { ...warning('TRANSITION', 'ARABA'), spanish: 'Aviso Amarillo por nieve en Álava.' },
      { ...warning('CORE', 'ARABA'), spanish: 'Aviso Amarillo por nieve.', day: '2026-12-19' },
      {
        ...warning('GIPUZKOA_COAST', 'GIPUZKOA'),
        spanish: 'Aviso Amarillo por nieve.',
        severity: 'ORANGE',
      },
    ]);

    expect(groups.map((group) => group.zones)).toEqual([
      ['BIZKAIA_COAST', 'BIZKAIA_INTERIOR'],
      ['TRANSITION'],
      ['CORE'],
      ['GIPUZKOA_COAST'],
    ]);
  });

  it('reads the hours a warning is for from its words', () => {
    expect(warningHours('Aviso Amarillo por nieve desde las 06 hasta las 18 hora local.')).toEqual({
      from: 6,
      to: 18,
    });
    expect(warningHours('Aviso Amarillo por viento desde las 00 hasta las 24 hora local.')).toEqual(
      {
        from: 0,
        to: 24,
      },
    );
    // Not said in those terms, or not hours of one day: nothing is made of them.
    expect(warningHours('Aviso Amarillo por nieve por encima de 800 m.')).toBeNull();
    expect(warningHours('Aviso Amarillo desde las 22 hasta las 06 hora local.')).toBeNull();
    expect(warningHours(null)).toBeNull();
  });

  it('says where a warning is for in as few words as say it', () => {
    expect(
      warningPlaces([
        'BIZKAIA_COAST',
        'BIZKAIA_INTERIOR',
        'GIPUZKOA_COAST',
        'GIPUZKOA_INTERIOR',
        'TRANSITION',
        'CORE',
      ]),
    ).toEqual(['Todo Euskadi']);
    expect(warningPlaces(['BIZKAIA_INTERIOR', 'BIZKAIA_COAST', 'TRANSITION'])).toEqual([
      'Centro de Álava',
      'Bizkaia',
    ]);
    expect(warningPlaces(['GIPUZKOA_COAST'])).toEqual(['Costa de Gipuzkoa']);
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

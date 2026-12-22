import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../../api/api-configuration';
import { MountainPass, WeatherWarning } from '../../api/models';
import { LiveMap } from '../../map/live-map';
import { PassesPage } from './passes-page';

/** MapLibre needs WebGL, which the test DOM does not have. */
@Component({ selector: 'bd-live-map', template: '' })
class LiveMapStub {
  readonly passes = input<MountainPass[] | null>();
  readonly openPasses = input<boolean>();
  readonly layerToggles = input<boolean>();
  readonly label = input<string>();
}

describe('PassesPage', () => {
  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [PassesPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    }).overrideComponent(PassesPage, {
      remove: { imports: [LiveMap] },
      add: { imports: [LiveMapStub] },
    });
    await TestBed.compileComponents();
  });

  async function open(bulletin: MountainPass[], warnings: WeatherWarning[] = []) {
    const fixture = TestBed.createComponent(PassesPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/passes').flush(bulletin);
    http.expectOne('/api/v1/weather/warnings').flush({ readAt: '2026-12-18T07:30:00Z', warnings });
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  it('keeps the room of what is coming while the bulletin loads, as shapes, and says that it is loading', async () => {
    const fixture = TestBed.createComponent(PassesPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    // The heading needs no data; under it, and where the passes and the map will be, shapes.
    expect(page.querySelector('h1')?.textContent).toBe('Puertos de montaña');
    expect(text(page.querySelector('.head .loading'))).toBe('Cargando…');
    expect(page.querySelectorAll('.pass-skeleton')).toHaveLength(2);
    expect(page.querySelector('.restricted')?.getAttribute('aria-hidden')).toBe('true');
    expect(page.querySelector('.map-area .skeleton-map')).not.toBeNull();
    expect(page.querySelector('bd-live-map')).toBeNull();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/passes').flush([pass('Urkiola', 'BI-623', 'BIZKAIA')]);
    http
      .expectOne('/api/v1/weather/warnings')
      .flush({ readAt: '2026-12-18T07:30:00Z', warnings: [] });
    await fixture.whenStable();

    expect(page.querySelector('.skeleton')).toBeNull();
    expect(page.querySelector('.skeleton-map')).toBeNull();
    expect(page.textContent).not.toContain('Cargando…');
    expect(page.querySelector('bd-live-map')).not.toBeNull();
  });

  it('says that every pass is open, and lists them by province under their names', async () => {
    const { page } = await open([
      pass('Urkiola', 'BI-623', 'BIZKAIA'),
      pass('Altube', 'AP-68', 'ARABA'),
      pass('Barazar', 'N-240', 'BIZKAIA'),
      pass('Etzegarate', 'N-1', 'GIPUZKOA'),
    ]);

    expect(text(page.querySelector('.status'))).toBe('Los 4 puertos están abiertos.');
    expect(text(page.querySelector('.bulletin'))).toBe(
      'Según el boletín de la Dirección de Tráfico del 18 dic, 07:18.',
    );
    expect(page.querySelector('.restricted')).toBeNull();
    const provinces = [...page.querySelectorAll('.province')].map((province) => ({
      name: text(province.querySelector('h3')),
      passes: [...province.querySelectorAll('strong')].map(text),
    }));
    expect(provinces).toEqual([
      { name: 'Álava 1', passes: ['Altube'] },
      { name: 'Bizkaia 2', passes: ['Barazar', 'Urkiola'] },
      { name: 'Gipuzkoa 1', passes: ['Etzegarate'] },
    ]);
    // Each row leads to its road, and says the state once: the bulletin's time is at the top.
    const row = page.querySelector('.province a')!;
    expect(row.getAttribute('href')).toBe('/carretera/ap-68');
    expect(text(row)).toBe('Altube AP-68 Abierto');
    expect(TestBed.inject(Title).getTitle()).toContain('Puertos de montaña de Euskadi hoy');
  });

  it('puts first the passes that ask something of a driver, and counts them', async () => {
    const { page } = await open([
      pass('Urkiola', 'BI-623', 'BIZKAIA', {
        cars: 'CHAINS',
        lorries: 'CLOSED',
        articulated: 'CLOSED',
        cause: 'Nevando',
      }),
      pass('Morga', 'BI-3148', 'BIZKAIA', {
        cars: 'CAUTION',
        lorries: 'CAUTION',
        articulated: 'CAUTION',
      }),
      pass('Altube', 'AP-68', 'ARABA'),
    ]);

    expect(text(page.querySelector('.status'))).toBe(
      '2 puertos de los 3 piden precaución o cadenas, o están cerrados.',
    );
    const restricted = page.querySelector('.restricted')!;
    expect([...restricted.querySelectorAll('strong')].map(text)).toEqual(['Urkiola', 'Morga']);
    expect(text(restricted)).toContain(
      'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
    );
    expect(text(restricted)).toContain('Nevando');
  });

  it('finds a pass by its name or its road, whatever the accents', async () => {
    const { fixture, page } = await open([
      pass('Urkiola', 'BI-623', 'BIZKAIA'),
      pass('Urduñako mendatea/Puerto de Orduña', 'A-2625', 'ARABA'),
      pass('Etzegarate', 'N-1', 'GIPUZKOA'),
    ]);
    const names = () => [...page.querySelectorAll('.province strong')].map(text);

    fixture.componentInstance['query'].set('orduna');
    await fixture.whenStable();
    expect(names()).toEqual(['Urduñako mendatea/Puerto de Orduña']);

    fixture.componentInstance['query'].set('n1');
    await fixture.whenStable();
    expect(names()).toEqual(['Etzegarate']);

    fixture.componentInstance['query'].set('aneto');
    await fixture.whenStable();
    expect(names()).toEqual([]);
    expect(text(page.querySelector('.empty'))).toBe(
      'Ningún puerto con ese nombre ni en esa carretera.',
    );

    // The way back to every pass.
    (page.querySelector('button.clear') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(names()).toHaveLength(3);
    expect(page.querySelector('.empty')).toBeNull();
  });

  it('draws every pass on the map, open ones too', async () => {
    const { fixture, page } = await open([
      pass('Sollube', 'BI-631', 'BIZKAIA'),
      pass('Barezi', 'BI-631', 'BIZKAIA', { longitude: null, latitude: null }),
    ]);

    const map = fixture.debugElement.query((element) => element.name === 'bd-live-map')
      .componentInstance as LiveMapStub;
    expect(map.passes()).toHaveLength(2);
    expect(map.openPasses()).toBe(true);
    expect(map.layerToggles()).toBe(false);
    // An open pass that nothing places is on the list and that is all: not worth a line.
    expect(page.querySelector('.note')).toBeNull();
  });

  const nowhere = { longitude: null, latitude: null };
  const chains = { cars: 'CHAINS' as const, level: 'T: Cadenas C: Cadenas A: Cerrado' };

  it('says so when a pass that asks something of drivers is not on the map', async () => {
    const { page } = await open([
      pass('Sollube', 'BI-631', 'BIZKAIA'),
      pass('Barezi', 'BI-631', 'BIZKAIA', { ...nowhere, ...chains }),
      pass('Otro', 'BI-633', 'BIZKAIA', nowhere),
    ]);

    expect(text(page.querySelector('.note'))).toBe(
      'Barezi no aparece en el mapa: no se publica dónde está.',
    );
  });

  it('names them all when more than one such pass is missing from the map', async () => {
    const { page } = await open([
      pass('Barezi', 'BI-631', 'BIZKAIA', { ...nowhere, ...chains }),
      pass('Otro', 'BI-633', 'BIZKAIA', { ...nowhere, ...chains }),
    ]);

    expect(text(page.querySelector('.note'))).toBe(
      'Barezi y Otro no aparecen en el mapa: no se publica dónde están.',
    );
  });

  it('says what Euskalmet warns of, which is what closes a pass', async () => {
    const { page } = await open(
      [pass('Urkiola', 'BI-623', 'BIZKAIA')],
      [
        {
          id: 'BIZKAIA_INTERIOR/2026-12-18/SNOW',
          zone: 'BIZKAIA_INTERIOR',
          province: 'BIZKAIA',
          day: '2026-12-18',
          severity: 'ORANGE',
          cause: 'SNOW',
          spanish: 'Alerta Naranja por nieve desde las 06 hasta las 18 hora local.',
          basque: 'Alerta Laranja elurragatik 06etatik 18etara.',
          issuedAt: '2026-12-18T06:00:00Z',
        },
      ],
    );

    const weather = page.querySelector('.weather')!;
    expect(text(weather.querySelector('h2'))).toBe('Avisos meteorológicos');
    expect(text(weather.querySelector('li'))).toContain('Nieve Alerta naranja Interior de Bizkaia');
    expect(text(weather.querySelector('.words'))).toBe(
      'Alerta Naranja por nieve desde las 06 hasta las 18 hora local.',
    );
  });

  it('says nothing of the weather when Euskalmet warns of nothing', async () => {
    const { page } = await open([pass('Urkiola', 'BI-623', 'BIZKAIA')]);

    expect(page.querySelector('.weather')).toBeNull();
  });

  it('says so when there is no bulletin, as out of season', async () => {
    const { page } = await open([]);

    expect(text(page.querySelector('.lead'))).toContain('Ahora no hay boletín de puertos');
    expect(page.querySelector('bd-live-map')).toBeNull();
    expect(page.querySelector('.all')).toBeNull();
  });
});

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function pass(
  name: string,
  road: string,
  province: MountainPass['province'],
  more: Partial<MountainPass> = {},
): MountainPass {
  return {
    id: `${road}/${name}`,
    name,
    road,
    province,
    direction: null,
    cause: null,
    cars: 'OPEN',
    lorries: 'OPEN',
    articulated: 'OPEN',
    level: 'T: Abierto C: Abierto A: Abierto',
    reportedAt: '2026-12-18T06:18:18Z',
    longitude: -2.6,
    latitude: 43.1,
    ...more,
  };
}

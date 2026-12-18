import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/core';
import { WeatherWarning } from '../api/models';
import { Now } from '../core/now';
import { WeatherWarningList } from './weather-warning-list';

describe('WeatherWarningList', () => {
  // Midday of 18 Dec 2026 in the Basque Country.
  const NOW = Date.parse('2026-12-18T11:00:00Z');

  async function create(warnings: WeatherWarning[], lang = 'es') {
    TestBed.configureTestingModule({
      imports: [WeatherWarningList],
      providers: [{ provide: Now, useValue: { value: () => NOW } }],
    });
    TestBed.inject(DOCUMENT).documentElement.lang = lang;
    const fixture = TestBed.createComponent(WeatherWarningList);
    fixture.componentRef.setInput('warnings', warnings);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    TestBed.inject(DOCUMENT).documentElement.lang = '';
  });

  it('says what each warning is about, its level, its zone, its day and Euskalmet’s own words', async () => {
    const list = await create([
      warning({ severity: 'ORANGE', cause: 'SNOW', zone: 'BIZKAIA_INTERIOR', day: '2026-12-18' }),
      warning({ severity: 'YELLOW', cause: 'WIND', zone: 'CORE', day: '2026-12-19' }),
      warning({ severity: 'YELLOW', cause: 'FROST', zone: 'TRANSITION', day: '2026-12-20' }),
    ]);
    const cards = [...list.querySelectorAll('li')];

    expect(cards.map((card) => card.getAttribute('data-severity'))).toEqual([
      'ORANGE',
      'YELLOW',
      'YELLOW',
    ]);
    expect(text(cards[0])).toBe(
      'Nieve Alerta naranja Interior de Bizkaia · Hoy Alerta Naranja por nieve desde las 06 hasta las 18 hora local.',
    );
    expect(text(cards[1].querySelector('.where'))).toBe('Sur de Álava, eje del Ebro · Mañana');
    // Further off, the day by its name.
    expect(text(cards[2].querySelector('.where'))).toBe(
      'Centro de Álava · domingo, 20 de diciembre',
    );
    expect(text(cards[2].querySelector('strong'))).toBe('Heladas');
    expect(text(list.querySelector('.source'))).toBe(
      'Avisos de Euskalmet, la agencia vasca de meteorología.',
    );
  });

  it('shows Euskalmet’s Spanish words marked as Spanish, whatever the page’s language', async () => {
    const list = await create([warning({})]);
    const words = list.querySelector('.words')!;

    expect(words.getAttribute('lang')).toBe('es');
    expect(text(words)).toContain('Alerta Naranja por nieve');
  });

  it('shows its Basque words on a Basque page, and the Spanish ones when it has none', async () => {
    const list = await create(
      [warning({}), warning({ id: 'other', basque: null, zone: 'CORE' })],
      'eu',
    );
    const words = [...list.querySelectorAll('.words')];

    expect(words[0].getAttribute('lang')).toBe('eu');
    expect(text(words[0])).toBe('Alerta Laranja elurragatik 06etatik 18etara ordu lokala.');
    expect(text(words[1])).toContain('Alerta Naranja por nieve');
  });
});

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function warning(more: Partial<WeatherWarning>): WeatherWarning {
  return {
    id: 'BIZKAIA_INTERIOR/2026-12-18/SNOW',
    zone: 'BIZKAIA_INTERIOR',
    province: 'BIZKAIA',
    day: '2026-12-18',
    severity: 'ORANGE',
    cause: 'SNOW',
    spanish: 'Alerta Naranja por nieve desde las 06 hasta las 18 hora local.',
    basque: 'Alerta Laranja elurragatik 06etatik 18etara ordu lokala.',
    issuedAt: '2026-12-18T06:00:00Z',
    ...more,
  };
}

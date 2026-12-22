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
    expect(text(cards[0])).toBe('Nieve Alerta naranja Interior de Bizkaia · Hoy, 06–18 h');
    expect(text(cards[1].querySelector('.where'))).toBe(
      'Sur de Álava, eje del Ebro · Mañana, 06–18 h',
    );
    // Further off, the day by its name.
    expect(text(cards[2].querySelector('.where'))).toBe(
      'Centro de Álava · domingo, 20 de diciembre, 06–18 h',
    );
    expect(text(cards[2].querySelector('strong'))).toBe('Heladas');
    expect(text(list.querySelector('.source'))).toBe(
      'Avisos de Euskalmet, la agencia vasca de meteorología.',
    );
  });

  it('shows the highest level on the card’s plate, and a lower one in its own line', async () => {
    const list = await create([
      warning({ id: 'y', severity: 'YELLOW', cause: 'FROST' }),
      warning({ severity: 'RED', cause: 'SNOW' }),
      warning({ id: 'o', severity: 'ORANGE', cause: 'WIND' }),
    ]);
    const card = list.querySelector('.card')!;
    const lines = [...list.querySelectorAll('li')];

    expect(list.querySelectorAll('.plate')).toHaveLength(1);
    expect(text(card.querySelector('.plate'))).toBe('Alarma roja');
    expect(card.className).toContain('level-severe');
    // Every line says its level to a screen reader, after what it is about; the lower ones to the
    // eye as well, in their colours.
    expect(lines.map((line) => text(line.querySelector('strong + .level')))).toEqual([
      'Aviso amarillo',
      'Alarma roja',
      'Alerta naranja',
    ]);
    expect(
      lines.map((line) => line.querySelector('.level')!.classList.contains('visually-hidden')),
    ).toEqual([false, true, false]);
    expect(lines.map((line) => line.className)).toEqual([
      'level-caution',
      'level-severe',
      'level-serious',
    ]);
  });

  it('takes the space of one card however many warnings there are', async () => {
    const list = await create([
      warning({ severity: 'YELLOW', cause: 'PERSISTENT_RAIN' }),
      warning({ id: 'w', severity: 'YELLOW', cause: 'WIND' }),
    ]);

    expect(list.querySelectorAll('.card')).toHaveLength(1);
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(list.querySelectorAll('details')).toHaveLength(1);
    expect(text(list.querySelector('summary'))).toBe('Ver los avisos de Euskalmet');
    expect(text(list.querySelector('.plate'))).toBe('Aviso amarillo');
  });

  it('makes one line of a warning issued alike for several zones, and names them in few words', async () => {
    const everywhere = (
      [
        'BIZKAIA_COAST',
        'BIZKAIA_INTERIOR',
        'GIPUZKOA_COAST',
        'GIPUZKOA_INTERIOR',
        'TRANSITION',
        'CORE',
      ] as const
    ).map((zone) => warning({ id: zone, zone, cause: 'WIND', severity: 'YELLOW' }));
    // Rain on the Cantabrian side: the two zones of Bizkaia and the two of Gipuzkoa.
    const cantabrian = everywhere
      .slice(0, 4)
      .map((each) => ({ ...each, id: each.id + '/rain', cause: 'PERSISTENT_RAIN' as const }));
    // And frost on one coast only, tomorrow.
    const coast = warning({
      id: 'coast',
      zone: 'GIPUZKOA_COAST',
      cause: 'FROST',
      day: '2026-12-19',
    });

    const list = await create([...everywhere, ...cantabrian, coast]);
    const cards = [...list.querySelectorAll('li')];

    expect(cards.map((card) => text(card.querySelector('strong')))).toEqual([
      'Viento',
      'Lluvia persistente',
      'Heladas',
    ]);
    expect(cards.map((card) => text(card.querySelector('.where')))).toEqual([
      'Todo Euskadi · Hoy, 06–18 h',
      'Bizkaia y Gipuzkoa · Hoy, 06–18 h',
      'Costa de Gipuzkoa · Mañana, 06–18 h',
    ]);
  });

  it('says the hours a warning is for, which only its words give', async () => {
    const list = await create([
      warning({
        id: 'a',
        spanish: 'Aviso Amarillo por viento desde las 00 hasta las 24 hora local.',
      }),
      warning({ id: 'b', zone: 'CORE', spanish: 'Aviso Amarillo por nieve por encima de 800 m.' }),
    ]);

    expect([...list.querySelectorAll('.where')].map(text)).toEqual([
      'Interior de Bizkaia · Hoy, todo el día',
      'Sur de Álava, eje del Ebro · Hoy',
    ]);
  });

  it('folds Euskalmet’s words under the card, and keeps what, where and when in sight', async () => {
    const list = await create([warning({})]);

    const folded = list.querySelector('details')!;
    expect(folded.open).toBe(false);
    expect(text(folded.querySelector('summary'))).toBe('Ver el aviso de Euskalmet');
    expect(text(folded.querySelector('p'))).toBe(
      'Nieve: Alerta Naranja por nieve desde las 06 hasta las 18 hora local.',
    );
    expect(text(list.querySelector('li .where'))).toBe('Interior de Bizkaia · Hoy, 06–18 h');
  });

  it('shows Euskalmet’s Spanish words marked as Spanish, whatever the page’s language', async () => {
    const list = await create([warning({})]);
    const words = list.querySelector('.words')!;

    expect(words.getAttribute('lang')).toBe('es');
    expect(text(words)).toContain('Alerta Naranja por nieve');
  });

  it('shows its Basque words on a Basque page, and the Spanish ones when it has none', async () => {
    const list = await create(
      [warning({}), warning({ id: 'other', basque: null, zone: 'CORE', cause: 'WIND' })],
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

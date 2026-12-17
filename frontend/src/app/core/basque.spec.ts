import {
  BASQUE_WEEKDAYS_SHORT,
  basqueDate,
  basqueDateTime,
  basqueFullDate,
  basqueList,
  basqueLongDate,
  basqueMonth,
  basqueRelative,
} from './basque';

describe('Basque formats', () => {
  const at = Date.parse('2026-12-13T07:30:00Z');

  it('writes dates as Basque does, in the Basque Country’s time', () => {
    expect(basqueDate(at, 'Europe/Madrid')).toBe('abe. 13');
    expect(basqueDateTime(at, 'Europe/Madrid')).toBe('abe. 13, 08:30');
    expect(basqueFullDate(at, 'Europe/Madrid')).toBe('2026ko abenduaren 13');
    expect(basqueFullDate(Date.parse('2021-05-01T10:00:00Z'), 'UTC')).toBe('2021eko maiatzaren 1');
    expect(basqueLongDate(at, 'Europe/Madrid')).toBe('igandea, 2026ko abenduaren 13');
    expect(basqueMonth(at, 'UTC', true)).toBe('abe. 26');
    expect(BASQUE_WEEKDAYS_SHORT[0]).toBe('al.');
  });

  it('says how long ago, or how soon', () => {
    expect(basqueRelative(-20)).toBe('orain');
    expect(basqueRelative(-5 * 60)).toBe('duela 5 min');
    expect(basqueRelative(-3 * 3600)).toBe('duela 3 h');
    expect(basqueRelative(-86400)).toBe('atzo');
    expect(basqueRelative(-5 * 86400)).toBe('duela 5 egun');
    expect(basqueRelative(2 * 3600)).toBe('2 h barru');
    expect(basqueRelative(86400)).toBe('bihar');
  });

  it('lists with "eta"', () => {
    expect(basqueList(['istripuak', 'matxurak', 'oztopoak'])).toBe(
      'istripuak, matxurak eta oztopoak',
    );
    expect(basqueList(['obrak'])).toBe('obrak');
  });
});

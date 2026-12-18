import { Formats } from './format';

describe('Formats', () => {
  const formats = new Formats('es');
  const now = Date.parse('2026-12-13T10:00:00Z');

  it('writes kilometre points and stretches', () => {
    expect(formats.kmRange(30, null)).toBe('km 30');
    expect(formats.kmRange(22.5, 19)).toBe('km 19–22,5');
    expect(formats.kmRange(30, 30)).toBe('km 30');
    expect(formats.kmRange(null, null)).toBeNull();
  });

  it('says when an incident is on the slip roads of a junction, not on the road', () => {
    expect(formats.place({ kmFrom: 30, kmTo: null, junction: false })).toBe('km 30');
    expect(formats.place({ kmFrom: 22.5, kmTo: 19 })).toBe('km 19–22,5');
    expect(formats.place({ kmFrom: 10, kmTo: null, junction: true })).toBe('enlace del km 10');
    expect(formats.place({ kmFrom: null, kmTo: null, junction: true })).toBeNull();
  });

  it('groups every count alike, in each language', () => {
    expect(formats.amount(847)).toBe('847');
    expect(formats.amount(3007)).toBe('3.007');
    expect(formats.amount(21909)).toBe('21.909');
    expect(new Formats('eu').amount(3007)).toBe('3.007');
    expect(new Formats('en').amount(3007)).toBe('3,007');
    // A kilometre point is not a count.
    expect(formats.number(22.5)).toBe('22,5');
  });

  it('writes how long something lasts, each unit with its space', () => {
    expect(formats.duration(35)).toBe('35 min');
    expect(formats.duration(60)).toBe('1 h');
    expect(formats.duration(130)).toBe('2 h 10 min');
    expect(formats.duration(3 * 1440)).toBe('3 días');
    expect(new Formats('en').duration(130)).toBe('2 hrs 10 mins');
  });

  it('names a day of the coming weeks by its weekday, in each language', () => {
    expect(formats.weekDay('2026-12-19')).toBe('sábado, 19 de diciembre');
    expect(new Formats('eu').weekDay('2026-12-19')).toBe('larunbata, abenduaren 19');
    expect(new Formats('en').weekDay('2026-12-19')).toBe('Saturday 19 December');
  });

  it('writes distances no more precisely than a phone knows them', () => {
    expect(formats.distance(12)).toBe('50 m');
    expect(formats.distance(324)).toBe('300 m');
    expect(formats.distance(960)).toBe('1 km');
    expect(formats.distance(2_449)).toBe('2,4 km');
    expect(formats.distance(18_400)).toBe('18 km');
  });

  it('says how long ago something happened', () => {
    expect(formats.relativeTime('2026-12-13T09:55:00Z', now)).toBe('hace 5 min');
    expect(formats.relativeTime('2026-12-13T07:00:00Z', now)).toBe('hace 3 h');
    expect(formats.relativeTime('2026-12-12T09:00:00Z', now)).toBe('ayer');
  });

  it('shows times in the Basque Country, whatever the server time zone', () => {
    expect(formats.clock('2026-12-13T07:30:00Z')).toBe('08:30');
  });
});

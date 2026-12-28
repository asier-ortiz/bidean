import { parseRoadCode, roadCodeSpellings, roadGroup, roadNetwork, roadQuery } from './road-code';

describe('road codes', () => {
  it.each([
    ['ap68', 'AP-68'],
    [' AP-1 ', 'AP-1'],
    ['n 1', 'N-1'],
    ['N - 634', 'N-634'],
    ['n-637', 'BI-30'],
    ['BI-10', 'A-8'],
    ['ap636', 'A-636'],
    ['GI-632', 'A-636'],
    ['N-I', 'N-1'],
    ['n-vi', 'N-6'],
    ['bi-30', 'BI-30'],
    ['GI2632', 'GI-2632'],
    ['n-121-a', 'N-121A'],
    ['N121A', 'N-121A'],
  ])('reads "%s" as %s, like the backend', (typed, code) => {
    expect(parseRoadCode(typed)).toBe(code);
  });

  it.each(['', 'bilbao', '12', 'A.MANTENIMIENTO'])('rejects "%s"', (typed) => {
    expect(parseRoadCode(typed)).toBeNull();
  });

  it('knows the other spellings of a code, as OpenStreetMap writes them', () => {
    expect(roadCodeSpellings('N-1')).toEqual(['N-1', 'N-I']);
    expect(roadCodeSpellings('N-6')).toEqual(['N-6', 'N-VI']);
    expect(roadCodeSpellings('N-634')).toEqual(['N-634']);
    expect(roadCodeSpellings('AP-1')).toEqual(['AP-1']);
    expect(roadCodeSpellings('N-121A')).toEqual(['N-121A', 'N-121-A']);
    // OpenStreetMap maps the A-8's stretch through Bilbao under its official name.
    expect(roadCodeSpellings('A-8')).toEqual(['A-8', 'BI-10']);
    // And the autovía between Beasain and Bergara as the AP-636; its old name is still about.
    expect(roadCodeSpellings('A-636')).toEqual(['A-636', 'AP-636', 'GI-632']);
  });

  it('turns a partial code into a prefix to match', () => {
    expect(roadQuery('ap6')).toBe('AP-6');
    expect(roadQuery('gi')).toBe('GI');
    expect(roadQuery('a-1')).toBe('A-1');
  });

  it('colours roads like their signs', () => {
    expect(roadNetwork('AP-68')).toBe('motorway');
    expect(roadNetwork('A-8')).toBe('motorway');
    expect(roadNetwork('A-2124')).toBe('regional');
    expect(roadNetwork('N-622')).toBe('national');
    expect(roadNetwork('BI-30')).toBe('regional');
  });

  it('lists motorways and national roads together, and the rest by province', () => {
    expect(roadGroup('A-15')).toBe('motorway');
    expect(roadGroup('N-634')).toBe('national');
    expect(roadGroup('A-2124')).toBe('araba');
    expect(roadGroup('BI-30')).toBe('bizkaia');
    expect(roadGroup('GI-20')).toBe('gipuzkoa');
    expect(roadGroup('NA-1')).toBe('other');
  });
});

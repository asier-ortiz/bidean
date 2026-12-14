import { decodeWay, encodeWay, wayLabel } from './ways';

describe('ways', () => {
  it('names a way after the town at that end of the road', () => {
    const towns = ['Irun', 'Donostia / San Sebastián', 'Galdakao'];

    expect(wayLabel('INCREASING', towns)).toBe('Hacia Galdakao');
    expect(wayLabel('DECREASING', towns)).toBe('Hacia Irun');
  });

  it('falls back on the kilometres when the ends are not known', () => {
    expect(wayLabel('INCREASING', [])).toBe('Km crecientes');
    expect(wayLabel('DECREASING', ['Andoain'])).toBe('Km decrecientes');
  });

  it('writes ways for links in no language in particular', () => {
    expect(encodeWay('INCREASING')).toBe('up');
    expect(decodeWay('down')).toBe('DECREASING');
    expect(decodeWay(undefined)).toBeUndefined();
  });
});

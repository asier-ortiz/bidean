import { googleMapsTraffic } from './google-maps';

describe('googleMapsTraffic', () => {
  it('links to Google Maps over the middle of a rectangle, with the traffic layer on', () => {
    // Bilbao, with the margin its page frames it with.
    const url = new URL(
      googleMapsTraffic({ minLon: -3.0, minLat: 43.21, maxLon: -2.88, maxLat: 43.3 }),
    );

    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/@');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('map_action')).toBe('map');
    expect(url.searchParams.get('layer')).toBe('traffic');
    expect(url.searchParams.get('center')).toBe('43.25500,-2.94000');
    // A town of some ten kilometres across fills a phone at zoom 12.
    expect(url.searchParams.get('zoom')).toBe('12');
  });

  it('zooms out for a province and a long road, and no closer than a few streets', () => {
    const zoom = (minLon: number, minLat: number, maxLon: number, maxLat: number) =>
      Number(
        new URL(googleMapsTraffic({ minLon, minLat, maxLon, maxLat })).searchParams.get('zoom'),
      );

    // Bizkaia, a hundred kilometres across.
    expect(zoom(-3.47, 42.96, -2.39, 43.48)).toBe(8);
    // A road from north to south: its height is what has to fit.
    expect(zoom(-2.7, 42.5, -2.65, 43.3)).toBe(9);
    // A village: not so close that the roads around it are out of sight.
    expect(zoom(-2.601, 43.0, -2.6, 43.001)).toBe(16);
    // Wider than the Basque Country: no further out than shows it whole.
    expect(zoom(-9, 36, 3, 44)).toBe(7);
  });

  it('writes the comma of the centre as the documentation asks', () => {
    expect(googleMapsTraffic({ minLon: -3, minLat: 43, maxLon: -2, maxLat: 44 })).toContain(
      'center=43.50000%2C-2.50000&',
    );
  });
});

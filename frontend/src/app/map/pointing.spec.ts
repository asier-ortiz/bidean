import { distanceInPixels } from './pointing';

/** A flat map, ten pixels to a degree. */
const project = ([lon, lat]: [number, number]) => ({ x: lon * 10, y: -lat * 10 });

describe('distanceInPixels', () => {
  it('measures to the nearest segment, not only to its ends', () => {
    const line = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [10, 0],
      ],
    };

    expect(distanceInPixels(project, { x: 50, y: -3 }, line)).toBe(3);
    expect(distanceInPixels(project, { x: 104, y: 3 }, line)).toBe(5);
  });

  it('takes the nearest of several lines', () => {
    const lines = {
      type: 'MultiLineString',
      coordinates: [
        [
          [0, 0],
          [0, 10],
        ],
        [
          [5, 0],
          [5, 10],
        ],
      ],
    };

    expect(distanceInPixels(project, { x: 48, y: -50 }, lines)).toBe(2);
  });

  it('finds no road in anything but lines', () => {
    expect(distanceInPixels(project, { x: 0, y: 0 }, { type: 'Point', coordinates: [0, 0] })).toBe(
      Infinity,
    );
  });
});

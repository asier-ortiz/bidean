import { drawable } from './live-map';

describe('drawable', () => {
  it('keeps points and short stretches as published', () => {
    const point = { type: 'Point' as const, coordinates: [-2.9, 43.0] };
    const short = {
      type: 'LineString' as const,
      coordinates: [
        [-2.9, 43.0],
        [-2.89, 43.01],
      ],
    };

    expect(drawable(point)).toEqual([point]);
    expect(drawable(short)).toEqual([short]);
  });

  it('draws a long straight stretch as its two ends', () => {
    const long = {
      type: 'LineString' as const,
      coordinates: [
        [-2.2, 43.1],
        [-1.9, 43.3],
      ],
    };

    expect(drawable(long)).toEqual([
      { type: 'Point', coordinates: [-2.2, 43.1] },
      { type: 'Point', coordinates: [-1.9, 43.3] },
    ]);
  });

  it('keeps a long stretch that already follows the road', () => {
    const traced = {
      type: 'LineString' as const,
      coordinates: [
        [-2.2, 43.1],
        [-2.05, 43.2],
        [-1.9, 43.3],
      ],
    };

    expect(drawable(traced)).toEqual([traced]);
  });

  it('has nothing to draw without a position', () => {
    expect(drawable(null)).toEqual([]);
  });
});

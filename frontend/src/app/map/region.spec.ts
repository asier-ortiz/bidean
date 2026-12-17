import { EUSKADI } from './euskadi';
import { Region, outside } from './region';

/** Twice the signed area, positive clockwise (x east, y north). */
function clockwise(ring: number[][]): boolean {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) {
    sum += (ring[i][0] - ring[i - 1][0]) * (ring[i][1] + ring[i - 1][1]);
  }
  return sum > 0;
}

describe('the region outside', () => {
  // A square with a square enclave, its rings in the "wrong" windings on purpose.
  const square: Region = {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [0, 0],
          [0, 2],
          [2, 2],
          [2, 0],
          [0, 0],
        ],
        [
          [0.5, 0.5],
          [1.5, 0.5],
          [1.5, 1.5],
          [0.5, 1.5],
          [0.5, 0.5],
        ],
      ],
    ],
  };

  it('is the world with the region cut out and its enclaves filled back in', () => {
    const [world, ...enclaves] = outside(square).coordinates;

    expect(world).toHaveLength(2);
    expect(world[0][0]).toEqual([-180, -85]);
    expect(enclaves).toHaveLength(1);
    expect(enclaves[0][0]).toContainEqual([1.5, 1.5]);
  });

  it('winds exteriors one way and holes the other, which is how MapLibre tells them apart', () => {
    const [world, ...enclaves] = outside(square).coordinates;

    expect(clockwise(world[0])).toBe(true);
    expect(clockwise(world[1])).toBe(false);
    expect(enclaves.every((enclave) => clockwise(enclave[0]))).toBe(true);
  });

  it('cuts out the Basque Country, with Treviño and Villaverde de Trucíos left outside', () => {
    const [world, ...enclaves] = outside(EUSKADI).coordinates;

    // The mainland and its islands.
    expect(world.length - 1).toBe(EUSKADI.coordinates.length);
    expect(enclaves).toHaveLength(2);
  });
});

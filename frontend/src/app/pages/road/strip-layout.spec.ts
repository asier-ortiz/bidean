import { layoutStrip } from './strip-layout';

describe('layoutStrip', () => {
  it('places incidents and cameras along the road in percent', () => {
    const layout = layoutStrip(
      0,
      100,
      [{ id: 'works', from: 20, to: 30 }],
      [{ id: 'camera', from: 50, to: null }],
      2,
    );

    expect(layout.segments).toEqual([
      { item: { id: 'works', from: 20, to: 30 }, left: 20, width: 10 },
    ]);
    expect(layout.incidents[0].left).toBe(25);
    expect(layout.cameras[0].left).toBe(50);
  });

  it('labels round kilometres, about six of them', () => {
    expect(layoutStrip(11, 104, [], [], 2).ticks.map((tick) => tick.km)).toEqual([
      20, 40, 60, 80, 100,
    ]);
    expect(layoutStrip(0, 9, [], [], 2).ticks.map((tick) => tick.km)).toEqual([0, 2, 4, 6, 8]);
  });

  it('merges markers that would overlap into one', () => {
    const layout = layoutStrip(
      0,
      100,
      [
        { id: 'a', from: 10, to: null },
        { id: 'b', from: 11, to: null },
        { id: 'c', from: 60, to: null },
      ],
      [],
      4,
    );

    expect(layout.incidents.map((cluster) => cluster.items.map((item) => item.id))).toEqual([
      ['a', 'b'],
      ['c'],
    ]);
    expect(layout.incidents[0].left).toBe(10.5);
  });

  it('widens a road too short to draw', () => {
    const layout = layoutStrip(5, 5, [], [], 2);

    expect([layout.from, layout.to]).toEqual([4, 6]);
  });
});

import { fillColor } from './hexagon-map';

describe('fillColor', () => {
  it('steps through the classes, each from one past the break below', () => {
    expect(fillColor([2, 5], ['#a', '#b', '#c'])).toEqual([
      'step',
      ['get', 'count'],
      '#a',
      3,
      '#b',
      6,
      '#c',
    ]);
  });

  it('is a single colour for a single class, which a step expression cannot be', () => {
    expect(fillColor([], ['#a'])).toBe('#a');
  });
});

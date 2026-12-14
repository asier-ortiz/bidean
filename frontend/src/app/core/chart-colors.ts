/**
 * Chart colours, per theme. Chosen with the method of the dataviz guide: one hue for magnitude (a blue
 * ramp, light to dark on a light page and dark to light on a dark one), and the accident red against
 * a recessive gray where one series is the point and the rest is context. Every mark clears 3:1
 * against its surface; text never wears a data colour.
 */
export interface ChartColors {
  ink: string;
  secondaryInk: string;
  grid: string;
  axis: string;
  surface: string;
  /** The series the chart is about, when it has one. */
  accent: string;
  /** Accidents, the same red as everywhere else in the app. */
  accident: string;
  /** Everything that is context. */
  context: string;
  /** Low to high, for heatmaps and the hexagon map. */
  ramp: string[];
}

const BLUE = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];

/** On the warm light panels (surface-container-lowest), where every chart sits. */
export const LIGHT_CHARTS: ChartColors = {
  ink: '#191919',
  secondaryInk: '#5f5f66',
  grid: '#e8e2d7',
  axis: '#c9c3b8',
  surface: '#faf7f0',
  accent: '#2370cd',
  accident: '#e53935',
  context: '#858585',
  ramp: BLUE,
};

export const DARK_CHARTS: ChartColors = {
  ink: '#efefef',
  secondaryInk: '#a3a3ab',
  grid: '#2c2e33',
  axis: '#474950',
  surface: '#111318',
  accent: '#519ced',
  accident: '#ef5350',
  context: '#7a7a7a',
  // Low values recede into the dark surface; high ones come forward.
  ramp: [...BLUE].reverse(),
};

import { DayCount, HourCount, KmCount, MonthCount } from '../api/models';
import { LIGHT_CHARTS } from './chart-colors';
import {
  calendarChart,
  hourChart,
  kilometreChart,
  kilometreRange,
  monthChart,
  monthRange,
  weekdayNames,
} from './history-charts';

type Options = Record<string, unknown> & { series: { data: unknown[] }[] };

describe('history charts', () => {
  const km = (km: number, accidents: number, breakdowns = 0): KmCount => ({
    km,
    accidents,
    breakdowns,
    obstructions: 0,
    roadworks: 5,
    other: 0,
  });

  it('lays a road out kilometre by kilometre, gaps included', () => {
    expect(kilometreRange([km(12, 1), km(10, 2)]).map((count) => count.km)).toEqual([10, 11, 12]);
    expect(kilometreRange([])).toEqual([]);
  });

  it('stacks accidents and the other unplanned incidents, leaving roadworks out', () => {
    const options = kilometreChart(
      [km(10, 2, 3), km(12, 1)],
      LIGHT_CHARTS,
      { label: 'A', unit: 'a' },
      { label: 'O', unit: 'o' },
    ) as Options;

    expect(options.series[0].data).toEqual([2, 0, 1]);
    expect(options.series[1].data).toEqual([3, 0, 0]);
  });

  it('fills every weekday and hour, Monday first', () => {
    const hours: HourCount[] = [
      { weekday: 1, hour: 8, count: 4 },
      { weekday: 7, hour: 23, count: 1 },
    ];

    const data = (hourChart(hours, LIGHT_CHARTS, 'es', 'x') as Options).series[0]
      .data as number[][];

    expect(data).toHaveLength(7 * 24);
    expect(data).toContainEqual([8, 0, 4]);
    expect(data).toContainEqual([23, 6, 1]);
    expect(weekdayNames('en')[0]).toBe('Mon');
  });

  it('shows months without data as gaps, not zeros', () => {
    const months: MonthCount[] = [
      { month: '2025-01', incidents: 40, accidents: 3 },
      { month: '2025-04', incidents: 10, accidents: 1 },
    ];

    expect(monthRange(months).map((entry) => entry.month)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
      '2025-04',
    ]);
    expect((monthChart(months, LIGHT_CHARTS, 'es', 'x', 'none') as Options).series[0].data).toEqual(
      [40, null, null, 10],
    );
  });

  it('draws a year of days on a calendar', () => {
    const days: DayCount[] = [{ day: '2025-03-01', count: 7 }];

    const options = calendarChart(
      days,
      '2025-01-01',
      '2025-12-31',
      LIGHT_CHARTS,
      'eu',
      'x',
    ) as Options & {
      calendar: { range: string[] };
    };

    expect(options.calendar.range).toEqual(['2025-01-01', '2025-12-31']);
    expect(options.series[0].data).toEqual([['2025-03-01', 7]]);
  });
});

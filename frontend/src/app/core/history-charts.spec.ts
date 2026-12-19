import { DayCount, HourCount, KmCount, MonthCount } from '../api/models';
import { LIGHT_CHARTS } from './chart-colors';
import {
  CALENDAR_ROW,
  busiestDays,
  busiestHours,
  calendarChart,
  calendarHeight,
  hourChart,
  kilometreChart,
  kilometreRange,
  kilometreStretches,
  monthChart,
  monthRange,
  weekdayNames,
  weekdayOf,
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
      'es',
      { label: 'A', unit: 'a' },
      { label: 'O', unit: 'o' },
    ) as Options;

    expect(options.series[0].data).toEqual([2, 0, 1]);
    expect(options.series[1].data).toEqual([3, 0, 0]);
  });

  it('draws a bar a kilometre while they fit', () => {
    expect(kilometreStretches([km(10, 2, 3), km(12, 1)], 40)).toEqual([
      { from: 10, to: 10, accidents: 2, others: 3 },
      { from: 11, to: 11, accidents: 0, others: 0 },
      { from: 12, to: 12, accidents: 1, others: 0 },
    ]);
    expect(kilometreStretches([], 40)).toEqual([]);
  });

  it('draws a long road in stretches from a round kilometre, where a bar each would not show', () => {
    // 130 kilometres in room for 40 bars: five kilometres a bar.
    const stretches = kilometreStretches([km(3, 1), km(7, 2, 1), km(8, 0, 4), km(132, 1)], 40);

    expect(stretches).toHaveLength(27);
    expect(stretches[0]).toEqual({ from: 0, to: 4, accidents: 1, others: 0 });
    expect(stretches[1]).toEqual({ from: 5, to: 9, accidents: 2, others: 5 });
    expect(stretches[26]).toEqual({ from: 130, to: 134, accidents: 1, others: 0 });
    expect(stretches.reduce((sum, stretch) => sum + stretch.accidents, 0)).toBe(4);
  });

  it('names a stretch by its two ends', () => {
    const options = kilometreChart(
      [km(3, 1), km(132, 1)],
      LIGHT_CHARTS,
      'es',
      { label: 'A', unit: 'accidentes' },
      { label: 'O', unit: 'otras' },
      40,
    ) as Options & {
      xAxis: { data: string[] };
      tooltip: { formatter: (params: { dataIndex: number }[]) => string };
    };

    expect(options.xAxis.data.slice(0, 3)).toEqual(['0', '5', '10']);
    expect(options.tooltip.formatter([{ dataIndex: 0 }])).toContain('km 0–4');
    expect(options.series[0].data).toHaveLength(27);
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

  it('picks the busiest hours and days, the most first, leaving out those with nothing', () => {
    const hours: HourCount[] = [
      { weekday: 5, hour: 18, count: 4 },
      { weekday: 1, hour: 8, count: 9 },
      { weekday: 3, hour: 8, count: 9 },
      { weekday: 2, hour: 3, count: 0 },
    ];
    expect(busiestHours(hours, 2)).toEqual([
      { weekday: 1, hour: 8, count: 9 },
      { weekday: 3, hour: 8, count: 9 },
    ]);
    expect(busiestHours(hours)).toHaveLength(3);

    const days: DayCount[] = [
      { day: '2026-02-14', count: 12 },
      { day: '2026-01-03', count: 30 },
      { day: '2026-01-02', count: 30 },
      { day: '2026-03-01', count: 0 },
    ];
    expect(busiestDays(days, 2).map((day) => day.day)).toEqual(['2026-01-02', '2026-01-03']);
    expect(busiestDays(days)).toHaveLength(3);
  });

  it('knows the weekday of a calendar day, Monday first', () => {
    // 14 February 2026 was a Saturday; 2 March 2026, a Monday.
    expect(weekdayOf('2026-02-14')).toBe(6);
    expect(weekdayOf('2026-03-02')).toBe(1);
    expect(weekdayOf('2026-03-01')).toBe(7);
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

  it('writes counts on the axis and in the tooltip as the pages do', () => {
    const months: MonthCount[] = [{ month: '2025-01', incidents: 3007, accidents: 3 }];
    const chart = (lang: 'es' | 'en') =>
      monthChart(months, LIGHT_CHARTS, lang, 'incidencias', 'none') as Options & {
        yAxis: { axisLabel: { formatter: (value: number) => string } };
        tooltip: { formatter: (params: { dataIndex: number }[]) => string };
      };

    expect(chart('es').yAxis.axisLabel.formatter(3000)).toBe('3.000');
    expect(chart('en').yAxis.axisLabel.formatter(3000)).toBe('3,000');
    expect(chart('es').tooltip.formatter([{ dataIndex: 0 }])).toContain('3.007 incidencias');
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

  it('runs the hours down a narrow screen, a row each, with the weekdays across', () => {
    const hours: HourCount[] = [{ weekday: 1, hour: 8, count: 4 }];
    const options = hourChart(hours, LIGHT_CHARTS, 'es', 'x', { vertical: true }) as Options & {
      xAxis: { data: string[] };
      yAxis: { data: string[]; inverse: boolean };
    };

    expect(options.series[0].data).toContainEqual([0, 8, 4]);
    expect(options.xAxis.data[0]).toBe('lun');
    expect(options.yAxis.data).toHaveLength(24);
    expect(options.yAxis.data[8]).toBe('08:00');
    expect(options.yAxis.inverse).toBe(true);
  });

  it('runs the weeks down a narrow screen, as tall as the weeks it touches', () => {
    const options = calendarChart([], '2025-01-01', '2025-12-31', LIGHT_CHARTS, 'es', 'x', {
      vertical: true,
    }) as Options & { calendar: { orient: string; cellSize: unknown[] } };

    expect(options.calendar.orient).toBe('vertical');
    expect(options.calendar.cellSize).toEqual(['auto', CALENDAR_ROW]);
    // 2025 starts on a Wednesday and ends on a Wednesday: 53 weeks, Monday first.
    expect(calendarHeight('2025-01-01', '2025-12-31')).toBe(28 + 53 * CALENDAR_ROW + 4);
    // Monday 2025-12-01 to Sunday 2025-12-28: four whole weeks.
    expect(calendarHeight('2025-12-01', '2025-12-28')).toBe(28 + 4 * CALENDAR_ROW + 4);
  });
});

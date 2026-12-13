import type { EChartsCoreOption } from 'echarts/core';
import { DayCount, HourCount, KmCount, MonthCount } from '../api/models';
import { ChartColors } from './chart-colors';
import { Lang } from './locale';
import { TIME_ZONE } from './format';

/**
 * ECharts options for the history charts, as pure functions of the data, the colours of the theme and
 * the language, so they are tested without drawing anything. Marks follow the dataviz guide: bars at
 * most 24 px wide with 4 px rounded ends, hairline solid gridlines, text in ink colours only.
 */

const BCP47: Record<Lang, string> = { es: 'es-ES', eu: 'eu-ES', en: 'en-GB' };

export interface Series {
  label: string;
  /** Shown before the number in tooltips: "12 accidents". */
  unit: string;
}

function axisStyle(colors: ChartColors) {
  return {
    axisLine: { lineStyle: { color: colors.axis } },
    axisTick: { show: false },
    axisLabel: { color: colors.secondaryInk, fontFamily: 'Barlow, system-ui, sans-serif' },
    splitLine: { lineStyle: { color: colors.grid, width: 1, type: 'solid' } },
  };
}

function tooltip(colors: ChartColors) {
  return {
    backgroundColor: colors.surface,
    borderColor: colors.grid,
    textStyle: { color: colors.ink, fontFamily: 'Barlow, system-ui, sans-serif' },
    confine: true,
  };
}

/** Every kilometre from the first to the last with data, so that the axis is the road, gaps included. */
export function kilometreRange(kilometres: KmCount[]): KmCount[] {
  if (kilometres.length === 0) {
    return [];
  }
  const byKm = new Map(kilometres.map((count) => [count.km, count]));
  const first = Math.min(...byKm.keys());
  const last = Math.max(...byKm.keys());
  const range: KmCount[] = [];
  for (let km = first; km <= last; km++) {
    range.push(
      byKm.get(km) ?? { km, accidents: 0, breakdowns: 0, obstructions: 0, roadworks: 0, other: 0 },
    );
  }
  return range;
}

/**
 * Accidents per kilometre, the black spots, in red; the other unplanned incidents stacked above in
 * gray, as context. Roadworks are left out: they are planned, not something that happens to drivers.
 */
export function kilometreChart(
  kilometres: KmCount[],
  colors: ChartColors,
  accidents: Series,
  others: Series,
): EChartsCoreOption {
  const range = kilometreRange(kilometres);
  const rest = (count: KmCount) => count.breakdowns + count.obstructions + count.other;
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.grid, opacity: 0.5 } },
      formatter: (params: { dataIndex: number }[]) => {
        const count = range[params[0].dataIndex];
        return `<strong>km ${count.km}</strong><br>${count.accidents} ${accidents.unit}<br>${rest(count)} ${others.unit}`;
      },
    },
    xAxis: {
      type: 'category',
      data: range.map((count) => String(count.km)),
      ...axisStyle(colors),
      splitLine: { show: false },
      axisLabel: { ...axisStyle(colors).axisLabel, interval: 'auto', hideOverlap: true },
    },
    yAxis: { type: 'value', minInterval: 1, ...axisStyle(colors), axisLine: { show: false } },
    series: [
      {
        name: accidents.label,
        type: 'bar',
        stack: 'incidents',
        barMaxWidth: 24,
        barCategoryGap: '20%',
        itemStyle: { color: colors.accident, borderColor: colors.surface, borderWidth: 1 },
        data: range.map((count) => count.accidents),
      },
      {
        name: others.label,
        type: 'bar',
        stack: 'incidents',
        barMaxWidth: 24,
        itemStyle: {
          color: colors.context,
          borderColor: colors.surface,
          borderWidth: 1,
          borderRadius: [4, 4, 0, 0],
        },
        data: range.map(rest),
      },
    ],
  };
}

/** Short weekday names, Monday first, in the page's language. */
export function weekdayNames(lang: Lang): string[] {
  const format = new Intl.DateTimeFormat(BCP47[lang], { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, day) => format.format(Date.UTC(2024, 0, 1 + day)));
}

/** When incidents start: a heatmap of weekdays by hour, one blue for "how many". */
export function hourChart(
  hours: HourCount[],
  colors: ChartColors,
  lang: Lang,
  unit: string,
): EChartsCoreOption {
  const days = weekdayNames(lang);
  const max = Math.max(1, ...hours.map((hour) => hour.count));
  const counts = new Map(hours.map((hour) => [`${hour.weekday}-${hour.hour}`, hour.count]));
  const data: [number, number, number][] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (let hour = 0; hour < 24; hour++) {
      data.push([hour, weekday - 1, counts.get(`${weekday}-${hour}`) ?? 0]);
    }
  }
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      formatter: (params: { value: [number, number, number] }) => {
        const [hour, day, count] = params.value;
        const pad = (value: number) => String(value).padStart(2, '0');
        return `<strong>${count} ${unit}</strong><br>${days[day]} ${pad(hour)}:00–${pad(hour + 1)}:00`;
      },
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, hour) => String(hour)),
      ...axisStyle(colors),
      axisLine: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'category',
      data: days,
      inverse: true,
      ...axisStyle(colors),
      axisLine: { show: false },
      splitLine: { show: false },
    },
    visualMap: {
      show: false,
      min: 0,
      max,
      inRange: { color: colors.ramp },
    },
    series: [
      {
        type: 'heatmap',
        data,
        itemStyle: { borderColor: colors.surface, borderWidth: 2, borderRadius: 3 },
        emphasis: { itemStyle: { borderColor: colors.ink, borderWidth: 1 } },
      },
    ],
  };
}

/** Every month from the first to the last, so that months without data show as gaps. */
export function monthRange(months: MonthCount[]): { month: string; count: MonthCount | null }[] {
  if (months.length === 0) {
    return [];
  }
  const byMonth = new Map(months.map((month) => [month.month, month]));
  const [firstYear, firstMonth] = months[0].month.split('-').map(Number);
  const [lastYear, lastMonth] = months[months.length - 1].month.split('-').map(Number);
  const range: { month: string; count: MonthCount | null }[] = [];
  for (let year = firstYear, month = firstMonth; year * 12 + month <= lastYear * 12 + lastMonth;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    range.push({ month: key, count: byMonth.get(key) ?? null });
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return range;
}

export function monthLabel(month: string, lang: Lang): string {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(BCP47[lang], {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(Date.UTC(year, number - 1, 1));
}

/** Incidents per month, one series. A month without data has no bar: the publication had a gap. */
export function monthChart(
  months: MonthCount[],
  colors: ChartColors,
  lang: Lang,
  unit: string,
  noData: string,
): EChartsCoreOption {
  const range = monthRange(months);
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.grid, opacity: 0.5 } },
      formatter: (params: { dataIndex: number }[]) => {
        const entry = range[params[0].dataIndex];
        const value = entry.count ? `${entry.count.incidents} ${unit}` : noData;
        return `<strong>${value}</strong><br>${monthLabel(entry.month, lang)}`;
      },
    },
    xAxis: {
      type: 'category',
      data: range.map((entry) => monthLabel(entry.month, lang)),
      ...axisStyle(colors),
      splitLine: { show: false },
      axisLabel: { ...axisStyle(colors).axisLabel, hideOverlap: true },
    },
    yAxis: { type: 'value', minInterval: 1, ...axisStyle(colors), axisLine: { show: false } },
    series: [
      {
        type: 'bar',
        barMaxWidth: 24,
        itemStyle: { color: colors.accent, borderRadius: [4, 4, 0, 0] },
        data: range.map((entry) => entry.count?.incidents ?? null),
      },
    ],
  };
}

/** A year of days as a calendar heatmap; for longer periods the months chart reads better. */
export function calendarChart(
  days: DayCount[],
  from: string,
  to: string,
  colors: ChartColors,
  lang: Lang,
  unit: string,
): EChartsCoreOption {
  const max = Math.max(1, ...days.map((day) => day.count));
  const names = weekdayNames(lang);
  const months = new Intl.DateTimeFormat(BCP47[lang], { month: 'short', timeZone: TIME_ZONE });
  const dayFormat = new Intl.DateTimeFormat(BCP47[lang], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return {
    animation: false,
    tooltip: {
      ...tooltip(colors),
      formatter: (params: { value: [string, number] }) => {
        const [day, count] = params.value;
        return `<strong>${count} ${unit}</strong><br>${dayFormat.format(Date.parse(day))}`;
      },
    },
    visualMap: { show: false, min: 0, max, inRange: { color: colors.ramp } },
    calendar: {
      range: [from, to],
      top: 24,
      left: 32,
      right: 8,
      bottom: 4,
      cellSize: ['auto', 'auto'],
      splitLine: { show: false },
      itemStyle: { color: colors.surface, borderColor: colors.surface, borderWidth: 2 },
      dayLabel: {
        firstDay: 1,
        nameMap: [names[6], ...names.slice(0, 6)],
        color: colors.secondaryInk,
        fontFamily: 'Barlow, system-ui, sans-serif',
      },
      monthLabel: {
        nameMap: Array.from({ length: 12 }, (_, month) => months.format(Date.UTC(2024, month, 15))),
        color: colors.secondaryInk,
        fontFamily: 'Barlow, system-ui, sans-serif',
      },
      yearLabel: { show: false },
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data: days.map((day) => [day.day, day.count]),
        itemStyle: { borderRadius: 2 },
      },
    ],
  };
}

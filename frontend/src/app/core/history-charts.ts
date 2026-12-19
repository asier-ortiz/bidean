import type { EChartsCoreOption } from 'echarts/core';
import { BASQUE_WEEKDAYS_SHORT, basqueLongDate, basqueMonth } from './basque';
import { DayCount, HourCount, KmCount, MonthCount } from '../api/models';
import { ChartColors } from './chart-colors';
import { Lang } from './locale';
import { TIME_ZONE, amounts } from './format';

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

/** The axis that counts incidents, its numbers written as the page's are: ECharts' own are English. */
function countAxis(colors: ChartColors, amount: (value: number) => string) {
  const style = axisStyle(colors);
  return {
    type: 'value',
    minInterval: 1,
    ...style,
    axisLine: { show: false },
    axisLabel: { ...style.axisLabel, formatter: amount },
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

/** A stretch of the road drawn as one bar: a kilometre, or a few when the chart has no room for each. */
export interface KmStretch {
  from: number;
  to: number;
  accidents: number;
  others: number;
}

/** How many kilometres a bar may stand for: round figures, so that its ends read as places. */
const STRETCH_SIZES = [1, 2, 5, 10, 20, 50];

/**
 * The road as bars from its first to its last kilometre with data, at most `maxBars` of them. A long
 * road on a phone has less than two pixels a kilometre, which draws nothing: there the bars stand for
 * stretches of a few kilometres, counted from a round one (30–34, 35–39).
 */
export function kilometreStretches(kilometres: KmCount[], maxBars = Infinity): KmStretch[] {
  const range = kilometreRange(kilometres);
  if (range.length === 0) {
    return [];
  }
  const first = range[0].km;
  const last = range[range.length - 1].km;
  const bars = (size: number) => Math.floor(last / size) - Math.floor(first / size) + 1;
  const size =
    STRETCH_SIZES.find((size) => bars(size) <= maxBars) ?? STRETCH_SIZES[STRETCH_SIZES.length - 1];
  const stretches: KmStretch[] = [];
  for (const count of range) {
    const from = Math.floor(count.km / size) * size;
    let stretch = stretches[stretches.length - 1];
    if (stretch?.from !== from) {
      stretch = { from, to: from + size - 1, accidents: 0, others: 0 };
      stretches.push(stretch);
    }
    stretch.accidents += count.accidents;
    stretch.others += count.breakdowns + count.obstructions + count.other;
  }
  return stretches;
}

/**
 * Accidents per kilometre, the black spots, in red; the other unplanned incidents stacked above in
 * gray, as context. Roadworks are left out: they are planned, not something that happens to drivers.
 * Where the chart is too narrow for a bar a kilometre, each bar is a stretch of a few.
 */
export function kilometreChart(
  kilometres: KmCount[],
  colors: ChartColors,
  lang: Lang,
  accidents: Series,
  others: Series,
  maxBars = Infinity,
): EChartsCoreOption {
  const stretches = kilometreStretches(kilometres, maxBars);
  const amount = amounts(lang);
  const place = (stretch: KmStretch) =>
    stretch.from === stretch.to ? `km ${stretch.from}` : `km ${stretch.from}–${stretch.to}`;
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.grid, opacity: 0.5 } },
      formatter: (params: { dataIndex: number }[]) => {
        const stretch = stretches[params[0].dataIndex];
        return `<strong>${place(stretch)}</strong><br>${amount(stretch.accidents)} ${accidents.unit}<br>${amount(stretch.others)} ${others.unit}`;
      },
    },
    xAxis: {
      type: 'category',
      data: stretches.map((stretch) => String(stretch.from)),
      ...axisStyle(colors),
      splitLine: { show: false },
      axisLabel: { ...axisStyle(colors).axisLabel, interval: 'auto', hideOverlap: true },
    },
    yAxis: countAxis(colors, amount),
    series: [
      {
        name: accidents.label,
        type: 'bar',
        stack: 'incidents',
        barMaxWidth: 24,
        barCategoryGap: '20%',
        itemStyle: { color: colors.accident, borderColor: colors.surface, borderWidth: 1 },
        data: stretches.map((stretch) => stretch.accidents),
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
        data: stretches.map((stretch) => stretch.others),
      },
    ],
  };
}

/** The hours with most incidents, the most first: what a heatmap of the week says, in a few rows. */
export function busiestHours(hours: HourCount[], most = 5): HourCount[] {
  return [...hours]
    .filter((hour) => hour.count > 0)
    .sort((a, b) => b.count - a.count || a.weekday - b.weekday || a.hour - b.hour)
    .slice(0, most);
}

/** The days with most incidents, the most first, the earlier first of two alike. */
export function busiestDays(days: DayCount[], most = 5): DayCount[] {
  return [...days]
    .filter((day) => day.count > 0)
    .sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))
    .slice(0, most);
}

/** Which weekday a calendar day (YYYY-MM-DD) is, Monday being 1 and Sunday 7. */
export function weekdayOf(day: string): number {
  return ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/** Short weekday names, Monday first, in the page's language. */
export function weekdayNames(lang: Lang): string[] {
  if (lang === 'eu') {
    return [...BASQUE_WEEKDAYS_SHORT];
  }
  const format = new Intl.DateTimeFormat(BCP47[lang], { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, day) => format.format(Date.UTC(2024, 0, 1 + day)));
}

/** How the heatmaps lie: across a wide screen, or down a narrow one, where marks across would be slivers. */
export interface HeatmapLayout {
  vertical?: boolean;
}

/**
 * When incidents start: a heatmap of weekdays by hour, one blue for "how many". Hours run across a
 * wide screen; down a narrow one, a row each, with the weekdays as columns.
 */
export function hourChart(
  hours: HourCount[],
  colors: ChartColors,
  lang: Lang,
  unit: string,
  { vertical = false }: HeatmapLayout = {},
): EChartsCoreOption {
  const days = weekdayNames(lang);
  const amount = amounts(lang);
  const pad = (value: number) => String(value).padStart(2, '0');
  const max = Math.max(1, ...hours.map((hour) => hour.count));
  const counts = new Map(hours.map((hour) => [`${hour.weekday}-${hour.hour}`, hour.count]));
  const data: [number, number, number][] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (let hour = 0; hour < 24; hour++) {
      const count = counts.get(`${weekday}-${hour}`) ?? 0;
      data.push(vertical ? [weekday - 1, hour, count] : [hour, weekday - 1, count]);
    }
  }
  const axis = {
    type: 'category',
    ...axisStyle(colors),
    axisLine: { show: false },
    splitLine: { show: false },
  };
  const dayAxis = { ...axis, data: days };
  const hourAxis = {
    ...axis,
    data: Array.from({ length: 24 }, (_, hour) => (vertical ? `${pad(hour)}:00` : String(hour))),
  };
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      formatter: (params: { value: [number, number, number] }) => {
        const [first, second, count] = params.value;
        const [hour, day] = vertical ? [second, first] : [first, second];
        return `<strong>${amount(count)} ${unit}</strong><br>${days[day]} ${pad(hour)}:00–${pad(hour + 1)}:00`;
      },
    },
    // Read from the top: Monday first across, midnight first down.
    xAxis: vertical ? { ...dayAxis, position: 'top' } : hourAxis,
    yAxis: { ...(vertical ? hourAxis : dayAxis), inverse: true },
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
  if (lang === 'eu') {
    return basqueMonth(Date.UTC(year, number - 1, 1), 'UTC', true);
  }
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
  const amount = amounts(lang);
  return {
    animation: false,
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(colors),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.grid, opacity: 0.5 } },
      formatter: (params: { dataIndex: number }[]) => {
        const entry = range[params[0].dataIndex];
        const value = entry.count ? `${amount(entry.count.incidents)} ${unit}` : noData;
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
    yAxis: countAxis(colors, amount),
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

/** Height of a week's row in the calendar laid down a narrow screen, in pixels. */
export const CALENDAR_ROW = 14;
/** Room above the calendar's rows for the weekday names, and below them. */
const CALENDAR_HEAD = 28;
const CALENDAR_FOOT = 4;

/** How tall the calendar laid down a narrow screen is: a row for every week it touches, Monday first. */
export function calendarHeight(from: string, to: string): number {
  const start = Date.parse(from);
  const days = Math.round((Date.parse(to) - start) / 86_400_000) + 1;
  // 1970-01-01 was a Thursday: 0 for Monday, 6 for Sunday.
  const offset = (Math.floor(start / 86_400_000) + 3) % 7;
  return CALENDAR_HEAD + Math.ceil((offset + days) / 7) * CALENDAR_ROW + CALENDAR_FOOT;
}

/**
 * A year of days as a calendar heatmap; for longer periods the months chart reads better. Weeks run
 * across a wide screen; down a narrow one, a row each, as tall as `calendarHeight` says.
 */
export function calendarChart(
  days: DayCount[],
  from: string,
  to: string,
  colors: ChartColors,
  lang: Lang,
  unit: string,
  { vertical = false }: HeatmapLayout = {},
): EChartsCoreOption {
  const max = Math.max(1, ...days.map((day) => day.count));
  const amount = amounts(lang);
  const names = weekdayNames(lang);
  const intlMonths = new Intl.DateTimeFormat(BCP47[lang], { month: 'short', timeZone: TIME_ZONE });
  const intlDays = new Intl.DateTimeFormat(BCP47[lang], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  // Basque by hand: browsers have no Basque names (basque.ts).
  const months = {
    format: (ms: number) =>
      lang === 'eu' ? basqueMonth(ms, TIME_ZONE, false) : intlMonths.format(ms),
  };
  const dayFormat = {
    format: (ms: number) => (lang === 'eu' ? basqueLongDate(ms, 'UTC') : intlDays.format(ms)),
  };
  return {
    animation: false,
    tooltip: {
      ...tooltip(colors),
      formatter: (params: { value: [string, number] }) => {
        const [day, count] = params.value;
        return `<strong>${amount(count)} ${unit}</strong><br>${dayFormat.format(Date.parse(day))}`;
      },
    },
    visualMap: { show: false, min: 0, max, inRange: { color: colors.ramp } },
    calendar: {
      range: [from, to],
      orient: vertical ? 'vertical' : 'horizontal',
      top: vertical ? CALENDAR_HEAD : 24,
      left: vertical ? 44 : 32,
      right: 8,
      bottom: vertical ? CALENDAR_FOOT : 4,
      cellSize: vertical ? ['auto', CALENDAR_ROW] : ['auto', 'auto'],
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

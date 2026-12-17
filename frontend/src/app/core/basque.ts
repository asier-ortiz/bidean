/**
 * Basque dates, times and lists, written by hand. Browsers ship no Basque formatting data (Chrome's
 * Intl answers eu-ES in the browser's own language: "hace 5 d", "13 dic", "lun"), and Node's, which
 * renders on the server, writes "abe. 13(a)": written here, a page reads the same from the server and
 * in any browser.
 */

const MONTHS = [
  'urtarrila',
  'otsaila',
  'martxoa',
  'apirila',
  'maiatza',
  'ekaina',
  'uztaila',
  'abuztua',
  'iraila',
  'urria',
  'azaroa',
  'abendua',
];
const MONTHS_SHORT = [
  'urt.',
  'ots.',
  'mar.',
  'api.',
  'mai.',
  'eka.',
  'uzt.',
  'abu.',
  'ira.',
  'urr.',
  'aza.',
  'abe.',
];
/** Monday first. */
const WEEKDAYS = [
  'astelehena',
  'asteartea',
  'asteazkena',
  'osteguna',
  'ostirala',
  'larunbata',
  'igandea',
];
export const BASQUE_WEEKDAYS_SHORT = ['al.', 'ar.', 'az.', 'og.', 'or.', 'lr.', 'ig.'];

interface Parts {
  year: number;
  /** 0 for January. */
  month: number;
  day: number;
  /** 0 for Monday. */
  weekday: number;
  time: string;
}

const PARTS = new Map<string, Intl.DateTimeFormat>();

/** The calendar date and time in a time zone, through a locale every browser has. */
function parts(ms: number, timeZone: string): Parts {
  let format = PARTS.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    PARTS.set(timeZone, format);
  }
  const values = Object.fromEntries(
    format.formatToParts(ms).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(values['year']),
    month: Number(values['month']) - 1,
    day: Number(values['day']),
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(values['weekday']),
    time: `${values['hour']}:${values['minute']}`,
  };
}

/** "2026ko", "2021eko": -eko after a year read ending in a consonant (bat, bost, hamar). */
function yearOf(year: number): string {
  const last = year % 10;
  const tens = Math.floor((year % 100) / 10);
  const consonant = last === 1 || last === 5 || (last === 0 && tens % 2 === 1);
  return `${year}${consonant ? 'eko' : 'ko'}`;
}

/** "abenduaren": the month a date is in. */
function monthOf(month: number): string {
  return MONTHS[month].replace(/a$/, '') + 'aren';
}

/** "abe. 13". */
export function basqueDate(ms: number, timeZone: string): string {
  const { month, day } = parts(ms, timeZone);
  return `${MONTHS_SHORT[month]} ${day}`;
}

/** "abe. 13, 08:30". */
export function basqueDateTime(ms: number, timeZone: string): string {
  const { month, day, time } = parts(ms, timeZone);
  return `${MONTHS_SHORT[month]} ${day}, ${time}`;
}

/** "2026ko abenduaren 13". */
export function basqueFullDate(ms: number, timeZone: string): string {
  const { year, month, day } = parts(ms, timeZone);
  return `${yearOf(year)} ${monthOf(month)} ${day}`;
}

/** "asteazkena, 2026ko abenduaren 13". */
export function basqueLongDate(ms: number, timeZone: string): string {
  return `${WEEKDAYS[parts(ms, timeZone).weekday]}, ${basqueFullDate(ms, timeZone)}`;
}

/** "larunbata, abenduaren 19": a day of this or next week, which needs no year. */
export function basqueWeekDay(ms: number, timeZone: string): string {
  const { month, day, weekday } = parts(ms, timeZone);
  return `${WEEKDAYS[weekday]}, ${monthOf(month)} ${day}`;
}

/** "abe. 26": a month on a chart's axis. */
export function basqueMonth(ms: number, timeZone: string, withYear: boolean): string {
  const { year, month } = parts(ms, timeZone);
  return withYear
    ? `${MONTHS_SHORT[month]} ${String(year % 100).padStart(2, '0')}`
    : MONTHS_SHORT[month];
}

/** "duela 5 min", "3 h barru", "atzo", "orain". */
export function basqueRelative(seconds: number): string {
  const abs = Math.abs(seconds);
  const [value, unit] =
    abs < 60
      ? [0, 'min']
      : abs < 3600
        ? [Math.round(abs / 60), 'min']
        : abs < 86400
          ? [Math.round(abs / 3600), 'h']
          : [Math.round(abs / 86400), 'egun'];
  if (value === 0) {
    return 'orain';
  }
  if (unit === 'egun' && value === 1) {
    return seconds < 0 ? 'atzo' : 'bihar';
  }
  return seconds < 0 ? `duela ${value} ${unit}` : `${value} ${unit} barru`;
}

/** "3 egun". */
export function basqueDays(days: number): string {
  return `${days} egun`;
}

/** "a, b eta c". */
export function basqueList(items: readonly string[]): string {
  return items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} eta ${items[items.length - 1]}`;
}

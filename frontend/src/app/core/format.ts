// Always grouping a number is ES2023's, a year past what the project otherwise compiles against.
/// <reference lib="es2023.intl" />
import {
  basqueDate,
  basqueDateTime,
  basqueDays,
  basqueFullDate,
  basqueRelative,
  basqueWeekDay,
} from './basque';
import { Lang } from './locale';

/** Every time is shown in the Basque Country's own time zone, whatever the server's is. */
export const TIME_ZONE = 'Europe/Madrid';

const BCP47: Record<Lang, string> = { es: 'es-ES', eu: 'eu-ES', en: 'en-GB' };

/**
 * Numbers in Basque are written as in Spanish (2,5 km; 21.858), and browsers that lack Basque data
 * would write them in their own language: Spanish's are used, the words written by hand (basque.ts).
 */
const NUMBERS: Record<Lang, string> = { es: 'es-ES', eu: 'es-ES', en: 'en-GB' };

/**
 * How many of something, as every page and chart writes it: "847", "3.007", "21.909". Spanish leaves
 * four digits ungrouped (3007) and groups five (21.909); side by side in a table or on two tiles they
 * read as two ways of writing, so counts are always grouped.
 */
export function amounts(lang: Lang): (value: number) => string {
  const format = new Intl.NumberFormat(NUMBERS[lang], {
    maximumFractionDigits: 0,
    useGrouping: 'always',
  });
  return (value) => format.format(value);
}

export class Formats {
  private readonly km: Intl.NumberFormat;
  private readonly count: (value: number) => string;
  private readonly relative: Intl.RelativeTimeFormat;
  private readonly day: Intl.DateTimeFormat;
  private readonly dayTime: Intl.DateTimeFormat;
  private readonly time: Intl.DateTimeFormat;
  private readonly fullDay: Intl.DateTimeFormat;
  private readonly weekDayOf: Intl.DateTimeFormat;
  private readonly minutes: Intl.NumberFormat;
  private readonly hours: Intl.NumberFormat;
  private readonly days: Intl.NumberFormat;
  private readonly metres: Intl.NumberFormat;
  private readonly kilometres: Intl.NumberFormat;

  private readonly basque: boolean;

  constructor(lang: Lang) {
    this.basque = lang === 'eu';
    const locale = this.basque ? NUMBERS[lang] : BCP47[lang];
    this.km = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    this.count = amounts(lang);
    this.relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    this.day = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      timeZone: TIME_ZONE,
    });
    this.dayTime = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: TIME_ZONE,
    });
    // Calendar days carry no time of day: read and written in UTC so they never shift.
    this.fullDay = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    this.weekDayOf = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
    this.minutes = new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'minute',
      unitDisplay: 'short',
    });
    // Short, as the minutes are: the narrow form loses the space ("2h 10 min").
    this.hours = new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'hour',
      unitDisplay: 'short',
    });
    this.days = new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' });
    this.metres = new Intl.NumberFormat(locale, { style: 'unit', unit: 'meter' });
    this.kilometres = new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'kilometer',
      maximumFractionDigits: 1,
    });
    this.time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: TIME_ZONE,
    });
  }

  /** "km 30", "km 19–22,5". */
  kmRange(from: number | null, to: number | null): string | null {
    if (from === null) {
      return null;
    }
    if (to === null || Math.abs(to - from) < 0.05) {
      return `km ${this.km.format(from)}`;
    }
    const [low, high] = from <= to ? [from, to] : [to, from];
    return `km ${this.km.format(low)}–${this.km.format(high)}`;
  }

  /**
   * Where along its road an incident is: "km 30", "km 19–22,5" or, on the slip roads of a junction
   * rather than on the road itself, "enlace del km 10".
   */
  place(at: {
    kmFrom: number | null;
    kmTo: number | null;
    junction?: boolean | null;
  }): string | null {
    if (at.junction && at.kmFrom !== null) {
      return $localize`:@@incident.junction:enlace del km ${this.km.format(at.kmFrom)}:km:`;
    }
    return this.kmRange(at.kmFrom, at.kmTo);
  }

  /** "350 m", "2,4 km", "18 km": no more precise than a position from a phone is. */
  distance(metres: number): string {
    if (metres < 950) {
      return this.metres.format(Math.max(50, Math.round(metres / 50) * 50));
    }
    const km = metres / 1000;
    return this.kilometres.format(km < 10 ? Math.round(km * 10) / 10 : Math.round(km));
  }

  /** A kilometre point: "30", "22,5". */
  number(value: number): string {
    return this.km.format(value);
  }

  /** How many of something: "847", "3.007", "21.909". */
  amount(value: number): string {
    return this.count(value);
  }

  /** "hace 5 min", "hace 3 h", "en 2 días". */
  relativeTime(iso: string, now: number): string {
    const seconds = Math.round((Date.parse(iso) - now) / 1000);
    if (this.basque) {
      return basqueRelative(seconds);
    }
    const abs = Math.abs(seconds);
    if (abs < 60) {
      return this.relative.format(0, 'minute');
    }
    if (abs < 3600) {
      return this.relative.format(Math.round(seconds / 60), 'minute');
    }
    if (abs < 86400) {
      return this.relative.format(Math.round(seconds / 3600), 'hour');
    }
    return this.relative.format(Math.round(seconds / 86400), 'day');
  }

  /** "1 may 2021", for a calendar day given as YYYY-MM-DD. */
  fullDate(day: string): string {
    if (this.basque) {
      return basqueFullDate(Date.parse(day), 'UTC');
    }
    return this.fullDay.format(Date.parse(day));
  }

  /** "sábado, 19 de diciembre", for a calendar day given as YYYY-MM-DD: a day near enough to need no year. */
  weekDay(day: string): string {
    if (this.basque) {
      return basqueWeekDay(Date.parse(day), 'UTC');
    }
    return this.weekDayOf.format(Date.parse(day));
  }

  /** "15 ene". */
  date(iso: string): string {
    if (this.basque) {
      return basqueDate(Date.parse(iso), TIME_ZONE);
    }
    return this.day.format(Date.parse(iso));
  }

  /** "15 ene, 08:30". */
  dateTime(iso: string): string {
    if (this.basque) {
      return basqueDateTime(Date.parse(iso), TIME_ZONE);
    }
    return this.dayTime.format(Date.parse(iso));
  }

  /** "35 min", "2 h 10 min", "3 días". */
  duration(minutes: number): string {
    if (minutes < 60) {
      return this.minutes.format(Math.max(1, Math.round(minutes)));
    }
    if (minutes < 48 * 60) {
      const hours = Math.floor(minutes / 60);
      const rest = Math.round(minutes - hours * 60);
      return rest === 0
        ? this.hours.format(hours)
        : `${this.hours.format(hours)} ${this.minutes.format(rest)}`;
    }
    const days = Math.round(minutes / 1440);
    return this.basque ? basqueDays(days) : this.days.format(days);
  }

  /** "08:30". */
  clock(iso: string): string {
    return this.time.format(Date.parse(iso));
  }
}

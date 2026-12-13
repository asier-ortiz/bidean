import { Lang } from './locale';

/** Every time is shown in the Basque Country's own time zone, whatever the server's is. */
export const TIME_ZONE = 'Europe/Madrid';

const BCP47: Record<Lang, string> = { es: 'es-ES', eu: 'eu-ES', en: 'en-GB' };

export class Formats {
  private readonly km: Intl.NumberFormat;
  private readonly relative: Intl.RelativeTimeFormat;
  private readonly day: Intl.DateTimeFormat;
  private readonly dayTime: Intl.DateTimeFormat;
  private readonly time: Intl.DateTimeFormat;

  constructor(lang: Lang) {
    const locale = BCP47[lang];
    this.km = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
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

  number(value: number): string {
    return this.km.format(value);
  }

  /** "hace 5 min", "hace 3 h", "en 2 días". */
  relativeTime(iso: string, now: number): string {
    const seconds = Math.round((Date.parse(iso) - now) / 1000);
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

  /** "15 ene". */
  date(iso: string): string {
    return this.day.format(Date.parse(iso));
  }

  /** "15 ene, 08:30". */
  dateTime(iso: string): string {
    return this.dayTime.format(Date.parse(iso));
  }

  /** "08:30". */
  clock(iso: string): string {
    return this.time.format(Date.parse(iso));
  }
}

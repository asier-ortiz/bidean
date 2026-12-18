import { TIME_ZONE } from './format';
import { Incident, closesRoad } from './incidents';

/** One day of the agenda: the roads that close on it. */
export interface AgendaDay {
  /** The calendar day in the Basque Country: "2026-12-19". */
  day: string;
  /** How many days from today: 0 today, 1 tomorrow. */
  ahead: number;
  closures: Incident[];
}

const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar day an instant falls on in the Basque Country: "2026-12-19". */
export function localDay(ms: number): string {
  return DAY.format(ms);
}

/**
 * The roads that are going to be closed, as their publishers announce them: the incidents that have
 * not started yet and will let nothing through (a race, works that take the whole road), by the day
 * they start and the soonest first.
 */
export function plannedClosures(incidents: readonly Incident[], now: number): AgendaDay[] {
  const today = Date.parse(localDay(now));
  const days = new Map<string, Incident[]>();
  for (const incident of incidents) {
    if (incident.properties.upcoming && closesRoad(incident)) {
      const day = localDay(Date.parse(incident.properties.validFrom));
      days.set(day, [...(days.get(day) ?? []), incident]);
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, closures]) => ({
      day,
      ahead: Math.round((Date.parse(day) - today) / 86_400_000),
      closures: closures.sort((a, b) =>
        a.properties.validFrom.localeCompare(b.properties.validFrom),
      ),
    }));
}

/** Closures a folded agenda shows, and the fewest worth folding away. */
const ROWS_SHOWN = 6;
const WORTH_FOLDING = 3;

/**
 * The days a folded agenda shows: whole days, the soonest first, until six closures are on screen.
 * All of them, when folding would hide only one or two closures.
 */
export function daysShownFolded(days: readonly AgendaDay[]): number {
  const total = days.reduce((sum, day) => sum + day.closures.length, 0);
  let shown = 0;
  let rows = 0;
  while (shown < days.length && rows < ROWS_SHOWN) {
    rows += days[shown].closures.length;
    shown++;
  }
  return total - rows < WORTH_FOLDING ? days.length : shown;
}

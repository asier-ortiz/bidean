import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { durations } from '../api/fn/incidents/durations';
import { TypicalDuration } from '../api/models';
import { Incident, IncidentType } from './incidents';

/**
 * A card says how long its kind of incident usually lasts only when that was measured over this many
 * of them. It stands on every card of that kind, so it asks for more than the road's own table does.
 */
export const ENOUGH_FOR_A_CARD = 30;

/** The kinds nobody plans the end of. Works and events end when their publisher says, not "usually". */
const UNPLANNED: readonly IncidentType[] = ['ACCIDENT', 'BREAKDOWN', 'OBSTRUCTION', 'CONGESTION'];

/** How long an incident may still last, going by the ones of its kind that have cleared. */
export interface DurationOutlook {
  /** It has already outlasted three in four of its kind. */
  long: boolean;
  /** The median, rounded to five minutes: half of its kind lasted less. */
  usualMinutes: number;
  /** The figures as measured, for whoever asks where that comes from. */
  measured: TypicalDuration;
}

/**
 * What to say on an incident's card about how long it may last, or null when nothing honest can be
 * said: it has not started, its publisher gives its end, its kind is planned, or too few of its kind
 * have been measured.
 */
export function durationOutlook(
  incident: Incident,
  measured: TypicalDuration | undefined,
  now: number,
): DurationOutlook | null {
  const { type, upcoming, validFrom, validUntil } = incident.properties;
  if (
    !measured ||
    measured.incidents < ENOUGH_FOR_A_CARD ||
    upcoming ||
    validUntil ||
    !UNPLANNED.includes(type)
  ) {
    return null;
  }
  const elapsedMinutes = (now - Date.parse(validFrom)) / 60_000;
  return {
    long: elapsedMinutes > measured.p75Minutes,
    usualMinutes: Math.max(5, Math.round(measured.medianMinutes / 5) * 5),
    measured,
  };
}

/**
 * How long each kind of incident usually lasts across the Basque Country, measured by Bidean from the
 * incidents it has seen clear. Read once and shared by every card.
 */
@Injectable({ providedIn: 'root' })
export class TypicalDurations {
  private readonly api = inject(Api);
  private readonly list = rxResource({ stream: () => this.api.invoke(durations) });

  readonly byType = computed(
    () =>
      new Map<IncidentType, TypicalDuration>(
        (this.list.hasValue() ? this.list.value() : []).map((entry) => [entry.type, entry]),
      ),
  );
}

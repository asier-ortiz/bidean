import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { warnings } from '../api/fn/weather/warnings';
import { WeatherWarning } from '../api/models';
import { reloadOnLiveRevision } from './live';
import { PROVINCES, Province, provinceName } from './provinces';

export type WarningZone = WeatherWarning['zone'];
export type WarningSeverity = WeatherWarning['severity'];
export type WarningCause = WeatherWarning['cause'];

/** The zones Euskalmet warns by, as a reader would call them. */
export function zoneName(zone: WarningZone): string {
  switch (zone) {
    case 'BIZKAIA_COAST':
      return $localize`:@@weather.zone.bizkaiaCoast:Costa de Bizkaia`;
    case 'BIZKAIA_INTERIOR':
      return $localize`:@@weather.zone.bizkaiaInterior:Interior de Bizkaia`;
    case 'GIPUZKOA_COAST':
      return $localize`:@@weather.zone.gipuzkoaCoast:Costa de Gipuzkoa`;
    case 'GIPUZKOA_INTERIOR':
      return $localize`:@@weather.zone.gipuzkoaInterior:Interior de Gipuzkoa`;
    case 'TRANSITION':
      return $localize`:@@weather.zone.transition:Centro de Álava`;
    case 'CORE':
      return $localize`:@@weather.zone.core:Sur de Álava, eje del Ebro`;
  }
}

/** A warning's level in Euskalmet's own words: a yellow "aviso", an orange "alerta", a red "alarma". */
export function severityName(severity: WarningSeverity): string {
  switch (severity) {
    case 'YELLOW':
      return $localize`:@@weather.severity.yellow:Aviso amarillo`;
    case 'ORANGE':
      return $localize`:@@weather.severity.orange:Alerta naranja`;
    case 'RED':
      return $localize`:@@weather.severity.red:Alarma roja`;
  }
}

/** What a warning is about. */
export function causeName(cause: WarningCause): string {
  switch (cause) {
    case 'SNOW':
      return $localize`:@@weather.cause.snow:Nieve`;
    case 'FROST':
      return $localize`:@@weather.cause.frost:Heladas`;
    case 'HEAVY_RAIN':
      return $localize`:@@weather.cause.heavyRain:Lluvia intensa`;
    case 'PERSISTENT_RAIN':
      return $localize`:@@weather.cause.persistentRain:Lluvia persistente`;
    case 'WIND':
      return $localize`:@@weather.cause.wind:Viento`;
    case 'OTHER':
      return $localize`:@@weather.cause.other:Aviso meteorológico`;
  }
}

/** The zones of each province, as Euskalmet divides it. */
const ZONES: Record<Province, readonly WarningZone[]> = {
  ARABA: ['TRANSITION', 'CORE'],
  BIZKAIA: ['BIZKAIA_COAST', 'BIZKAIA_INTERIOR'],
  GIPUZKOA: ['GIPUZKOA_COAST', 'GIPUZKOA_INTERIOR'],
};

/**
 * One warning as Euskalmet words it, with every zone it is for: it issues a warning zone by zone, the
 * same words for each, and wind over the whole country came on 18 Dec 2026 as six warnings alike.
 */
export interface WarningGroup {
  id: string;
  day: string;
  severity: WarningSeverity;
  cause: WarningCause;
  spanish: string | null;
  basque: string | null;
  zones: WarningZone[];
}

/** The warnings that say the same of the same day, as one each, in the order they came. */
export function groupWarnings(warnings: readonly WeatherWarning[]): WarningGroup[] {
  const groups = new Map<string, WarningGroup>();
  for (const warning of warnings) {
    const key = [warning.day, warning.severity, warning.cause, warning.spanish].join('|');
    const group = groups.get(key);
    if (group) {
      group.zones.push(warning.zone);
    } else {
      groups.set(key, {
        id: warning.id,
        day: warning.day,
        severity: warning.severity,
        cause: warning.cause,
        spanish: warning.spanish,
        basque: warning.basque,
        zones: [warning.zone],
      });
    }
  }
  return [...groups.values()];
}

/**
 * Where a warning is for, in as few words as say it: the whole country when every zone has it, a
 * province by its name when both its zones do, and a zone by its own otherwise.
 */
export function warningPlaces(zones: readonly WarningZone[]): string[] {
  if (PROVINCES.every((province) => ZONES[province].every((zone) => zones.includes(zone)))) {
    return [$localize`:@@weather.everywhere:Todo Euskadi`];
  }
  return PROVINCES.flatMap((province) => {
    const within = ZONES[province].filter((zone) => zones.includes(zone));
    return within.length === ZONES[province].length
      ? [provinceName(province)]
      : within.map(zoneName);
  });
}

/**
 * The hours a warning is for, which only its words give: "desde las 06 hasta las 18 hora local". Null
 * when they do not say so in those terms; the whole day is given as from 0 to 24.
 */
export function warningHours(spanish: string | null): { from: number; to: number } | null {
  const hours = spanish?.match(/desde las (\d{1,2}) hasta las (\d{1,2}) hora local/);
  if (!hours) {
    return null;
  }
  const from = Number(hours[1]);
  const to = Number(hours[2]);
  return from < to && to <= 24 ? { from, to } : null;
}

/**
 * Euskalmet's warnings that matter on the road, for today and the two days after, shared by the pages
 * that show them and read again when the traffic feed moves, which is often enough for warnings
 * issued a few times a day. None while they are not known: before the answer, when the API has not
 * read them lately, and when no key to Euskalmet has been given.
 */
@Injectable({ providedIn: 'root' })
export class WeatherWarnings {
  private readonly api = inject(Api);

  private readonly resource = rxResource({ stream: () => this.api.invoke(warnings) });

  /** The most serious first, as the API gives them. */
  readonly all = computed<WeatherWarning[]>(() =>
    this.resource.hasValue() && this.resource.value().readAt !== null
      ? this.resource.value().warnings
      : [],
  );

  /** Those of one province's zones. */
  in(province: Province | null): WeatherWarning[] {
    return province === null ? [] : this.all().filter((warning) => warning.province === province);
  }

  constructor() {
    reloadOnLiveRevision(() => this.resource.reload());
  }
}

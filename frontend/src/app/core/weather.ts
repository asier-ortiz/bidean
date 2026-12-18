import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { warnings } from '../api/fn/weather/warnings';
import { WeatherWarning } from '../api/models';
import { reloadOnLiveRevision } from './live';
import { Province } from './provinces';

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

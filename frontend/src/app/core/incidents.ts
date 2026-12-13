import { FeatureIncidentProperties, IncidentProperties } from '../api/models';
import { IconName } from '../shared/icons';

export type IncidentType = IncidentProperties['type'];
export type Incident = FeatureIncidentProperties;

interface TypeInfo {
  /** Label for one incident of the type. */
  one: string;
  /** Label for several, after a number. */
  many: string;
  icon: IconName;
  /** Lower first: what a driver most needs to know about. */
  rank: number;
}

export const INCIDENT_TYPES: Record<IncidentType, TypeInfo> = {
  ACCIDENT: {
    one: $localize`:@@type.accident.one:Accidente`,
    many: $localize`:@@type.accident.many:Accidentes`,
    icon: 'car-crash',
    rank: 0,
  },
  CLOSURE: {
    one: $localize`:@@type.closure.one:Corte`,
    many: $localize`:@@type.closure.many:Cortes`,
    icon: 'block',
    rank: 1,
  },
  BREAKDOWN: {
    one: $localize`:@@type.breakdown.one:Avería`,
    many: $localize`:@@type.breakdown.many:Averías`,
    icon: 'car-repair',
    rank: 2,
  },
  OBSTRUCTION: {
    one: $localize`:@@type.obstruction.one:Obstáculo`,
    many: $localize`:@@type.obstruction.many:Obstáculos`,
    icon: 'warning',
    rank: 3,
  },
  CONGESTION: {
    one: $localize`:@@type.congestion.one:Retención`,
    many: $localize`:@@type.congestion.many:Retenciones`,
    icon: 'traffic',
    rank: 4,
  },
  WEATHER: {
    one: $localize`:@@type.weather.one:Meteorología`,
    many: $localize`:@@type.weather.many:Avisos meteorológicos`,
    icon: 'ac-unit',
    rank: 5,
  },
  EVENT: {
    one: $localize`:@@type.event.one:Evento`,
    many: $localize`:@@type.event.many:Eventos`,
    icon: 'flag',
    rank: 6,
  },
  ROADWORKS: {
    one: $localize`:@@type.roadworks.one:Obras`,
    many: $localize`:@@type.roadworks.many:Obras`,
    icon: 'construction',
    rank: 7,
  },
  OTHER: {
    one: $localize`:@@type.other.one:Otra incidencia`,
    many: $localize`:@@type.other.many:Otras incidencias`,
    icon: 'info',
    rank: 8,
  },
};

/** The publisher's own sub-types that say more than the type; anything else is not shown. */
const DETAILS: Record<string, string> = {
  vehicleOffRoad: $localize`:@@detail.vehicleOffRoad:Salida de vía`,
  brokenDownVehicle: $localize`:@@detail.brokenDownVehicle:Vehículo averiado`,
  objectOnTheRoad: $localize`:@@detail.objectOnTheRoad:Objeto en la calzada`,
  athleticsMeeting: $localize`:@@detail.athleticsMeeting:Prueba deportiva`,
  cyclingRace: $localize`:@@detail.cyclingRace:Prueba ciclista`,
  motorSportRaceMeeting: $localize`:@@detail.motorSportRaceMeeting:Prueba de motor`,
  constructionWork: $localize`:@@detail.constructionWork:Obras de construcción`,
  maintenanceWork: $localize`:@@detail.maintenanceWork:Mantenimiento`,
  snowfall: $localize`:@@detail.snowfall:Nieve`,
  ice: $localize`:@@detail.ice:Hielo`,
};

export function incidentDetail(detail: string): string | null {
  return DETAILS[detail] ?? null;
}

const IMPACTS: Record<string, string> = {
  freeFlow: $localize`:@@impact.freeFlow:Circulación fluida`,
  heavy: $localize`:@@impact.heavy:Tráfico denso`,
  congested: $localize`:@@impact.congested:Retenciones`,
  impossible: $localize`:@@impact.impossible:Paso cortado`,
};

export function trafficImpact(impact: string | null): string | null {
  return impact ? (IMPACTS[impact] ?? null) : null;
}

/** Severity of the impact, for colouring the chip. */
export function impactLevel(impact: string | null): 'ok' | 'slow' | 'stopped' | null {
  switch (impact) {
    case 'freeFlow':
      return 'ok';
    case 'heavy':
    case 'congested':
      return 'slow';
    case 'impossible':
      return 'stopped';
    default:
      return null;
  }
}

/** Puts what matters first: by type, then the most recent. */
export function byImportance(a: Incident, b: Incident): number {
  return (
    INCIDENT_TYPES[a.properties.type].rank - INCIDENT_TYPES[b.properties.type].rank ||
    b.properties.validFrom.localeCompare(a.properties.validFrom)
  );
}

/**
 * Feeds write place names in capitals ("VITORIA-GASTEIZ", "MALABRIGO (POR ZALLA)"); those are shown
 * in title case. Names already in mixed case are kept as published.
 */
export function placeName(name: string | null): string | null {
  if (!name || name.trim().length === 0 || name === 'Desconocida') {
    return null;
  }
  if (name !== name.toUpperCase()) {
    return name;
  }
  return name
    .toLowerCase()
    .replace(
      /(^|[\s\-(/])(\p{L})/gu,
      (_, separator: string, letter: string) => separator + letter.toUpperCase(),
    )
    .replace(/\b(Por|De|Del|La|El|Y)\b/g, (word, _1, offset: number) =>
      offset === 0 ? word : word.toLowerCase(),
    );
}

/** "Sentido Bilbao", or "Ambos sentidos" when the feed says AMBOS. */
export function directionLabel(direction: string | null): string | null {
  const place = placeName(direction);
  if (!place) {
    return null;
  }
  if (place.toUpperCase() === 'AMBOS') {
    return $localize`:@@incident.bothDirections:Ambos sentidos`;
  }
  return $localize`:@@incident.direction:Sentido ${place}:place:`;
}

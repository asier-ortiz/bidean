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
  snowfall: $localize`:@@detail.snowfall:Nevada`,
  ice: $localize`:@@detail.ice:Hielo`,
  // The weather on the road and around it: DATEX's road conditions and poor environment.
  snowOnTheRoad: $localize`:@@detail.snowOnTheRoad:Nieve en la calzada`,
  freshSnow: $localize`:@@detail.freshSnow:Nieve reciente`,
  deepSnow: $localize`:@@detail.deepSnow:Nieve profunda`,
  packedSnow: $localize`:@@detail.packedSnow:Nieve compactada`,
  slushOnRoad: $localize`:@@detail.slushOnRoad:Nieve fundente en la calzada`,
  snowDrifts: $localize`:@@detail.snowDrifts:Acumulaciones de nieve`,
  icyPatches: $localize`:@@detail.icyPatches:Placas de hielo`,
  blackIce: $localize`:@@detail.blackIce:Hielo negro`,
  wetAndIcyRoad: $localize`:@@detail.wetAndIcyRoad:Calzada mojada y helada`,
  freezingOfWetRoads: $localize`:@@detail.freezingOfWetRoads:Calzada mojada helándose`,
  freezingRain: $localize`:@@detail.freezingRain:Lluvia helada`,
  slipperyRoad: $localize`:@@detail.slipperyRoad:Calzada deslizante`,
  surfaceWater: $localize`:@@detail.surfaceWater:Agua en la calzada`,
  // Hazards on the road that are not the weather: filed as obstructions.
  petrolOnRoadway: $localize`:@@detail.petrolOnRoadway:Gasolina en la calzada`,
  dieselOnRoad: $localize`:@@detail.dieselOnRoad:Gasóleo en la calzada`,
  oilOnRoad: $localize`:@@detail.oilOnRoad:Aceite en la calzada`,
  mudOnRoad: $localize`:@@detail.mudOnRoad:Barro en la calzada`,
  looseSandOnRoad: $localize`:@@detail.looseSandOnRoad:Arena en la calzada`,
  looseChippings: $localize`:@@detail.looseChippings:Gravilla suelta`,
  leavesOnRoad: $localize`:@@detail.leavesOnRoad:Hojas en la calzada`,
  roadSurfaceInPoorCondition: $localize`:@@detail.roadSurfaceInPoorCondition:Firme en mal estado`,
  heavySnowfall: $localize`:@@detail.heavySnowfall:Nevada intensa`,
  blizzard: $localize`:@@detail.blizzard:Ventisca`,
  blowingSnow: $localize`:@@detail.blowingSnow:Nieve y viento`,
  sleet: $localize`:@@detail.sleet:Aguanieve`,
  hail: $localize`:@@detail.hail:Granizo`,
  rain: $localize`:@@detail.rain:Lluvia`,
  heavyRain: $localize`:@@detail.heavyRain:Lluvia intensa`,
  thunderstorms: $localize`:@@detail.thunderstorms:Tormentas`,
  fog: $localize`:@@detail.fog:Niebla`,
  denseFog: $localize`:@@detail.denseFog:Niebla densa`,
  patchyFog: $localize`:@@detail.patchyFog:Bancos de niebla`,
  freezingFog: $localize`:@@detail.freezingFog:Niebla helada`,
  visibilityReduced: $localize`:@@detail.visibilityReduced:Visibilidad reducida`,
  strongWinds: $localize`:@@detail.strongWinds:Viento fuerte`,
  crosswinds: $localize`:@@detail.crosswinds:Viento lateral`,
  gustyWinds: $localize`:@@detail.gustyWinds:Rachas de viento`,
  strongGustsOfWind: $localize`:@@detail.strongGustsOfWind:Rachas fuertes de viento`,
  gales: $localize`:@@detail.gales:Temporal de viento`,
  frost: $localize`:@@detail.frost:Helada`,
  extremeCold: $localize`:@@detail.extremeCold:Frío intenso`,
  winterStorm: $localize`:@@detail.winterStorm:Temporal invernal`,
  badWeather: $localize`:@@detail.badWeather:Mal tiempo`,
  lowSunGlare: $localize`:@@detail.lowSunGlare:Sol bajo que deslumbra`,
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

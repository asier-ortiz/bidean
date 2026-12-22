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
  // Every traffic-management measure the feed publishes: restrictions as well as closed roads, which
  // their detail and their impact on traffic tell apart.
  CLOSURE: {
    one: $localize`:@@type.closure.one:Restricción`,
    many: $localize`:@@type.closure.many:Restricciones`,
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
    one: $localize`:@@type.weather.one:Aviso meteorológico`,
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
    one: $localize`:@@type.other.one:Incidencia`,
    many: $localize`:@@type.other.many:Otras incidencias`,
    icon: 'info',
    rank: 8,
  },
};

/** What a closed road is called, in a card's title and on the map alike. */
export const ROAD_CLOSED = $localize`:@@detail.roadClosed:Carretera cortada`;
/** A road announced to close and still open: said in place of "closed" until it is. */
export const CLOSURE_PLANNED = $localize`:@@detail.closurePlanned:Corte programado`;

/** The publisher's own sub-types that say more than the type; anything else is not shown. */
const DETAILS: Record<string, string> = {
  vehicleOffRoad: $localize`:@@detail.vehicleOffRoad:Salida de vía`,
  // Half of the accidents the feed publishes. Named as the Traffic Directorate's own reports do, in
  // Basque too: "Atzetik jotzea / Alcance", "Pertsona harrapatzea / Atropello a persona".
  rearCollision: $localize`:@@detail.rearCollision:Colisión por alcance`,
  collisionWithPerson: $localize`:@@detail.collisionWithPerson:Atropello`,
  brokenDownVehicle: $localize`:@@detail.brokenDownVehicle:Vehículo averiado`,
  objectOnTheRoad: $localize`:@@detail.objectOnTheRoad:Objeto en la calzada`,
  athleticsMeeting: $localize`:@@detail.athleticsMeeting:Prueba deportiva`,
  cyclingRace: $localize`:@@detail.cyclingRace:Prueba ciclista`,
  // The same race, as the Basque feed names it.
  bicycleRace: $localize`:@@detail.cyclingRace:Prueba ciclista`,
  motorSportRaceMeeting: $localize`:@@detail.motorSportRaceMeeting:Prueba de motor`,
  // Traffic that is not flowing as usual, without saying it is queueing.
  abnormalTraffic: $localize`:@@detail.abnormalTraffic:Circulación irregular`,
  roadClosed: ROAD_CLOSED,
  carriagewayClosures: $localize`:@@detail.carriagewayClosures:Calzada cortada`,
  laneClosures: $localize`:@@detail.laneClosures:Carril cortado`,
  constructionWork: $localize`:@@detail.constructionWork:Obras`,
  maintenanceWork: $localize`:@@detail.maintenanceWork:Trabajos de mantenimiento`,
  snowfall: $localize`:@@detail.snowfall:Nevada`,
  ice: $localize`:@@detail.ice:Hielo`,
  // The weather on the road and around it: DATEX's road conditions and poor environment.
  snowOnTheRoad: $localize`:@@detail.snowOnTheRoad:Nieve en la calzada`,
  freshSnow: $localize`:@@detail.freshSnow:Nieve reciente`,
  deepSnow: $localize`:@@detail.deepSnow:Nieve profunda`,
  packedSnow: $localize`:@@detail.packedSnow:Nieve compactada`,
  slushOnRoad: $localize`:@@detail.slushOnRoad:Nieve medio derretida en la calzada`,
  snowDrifts: $localize`:@@detail.snowDrifts:Acumulaciones de nieve`,
  icyPatches: $localize`:@@detail.icyPatches:Placas de hielo`,
  blackIce: $localize`:@@detail.blackIce:Hielo negro`,
  wetAndIcyRoad: $localize`:@@detail.wetAndIcyRoad:Calzada mojada y helada`,
  freezingOfWetRoads: $localize`:@@detail.freezingOfWetRoads:Calzada mojada con riesgo de hielo`,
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
  lowSunGlare: $localize`:@@detail.lowSunGlare:Deslumbramiento por el sol`,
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

/**
 * What the incident does to traffic, in words. A record of traffic not flowing as usual that also
 * says traffic flows freely contradicts itself (the feed's default value, it seems): nothing is said.
 */
export function trafficImpact(incident: Incident): string | null {
  const { type, trafficImpact: impact } = incident.properties;
  if (!impact || (type === 'CONGESTION' && impact === 'freeFlow')) {
    return null;
  }
  return IMPACTS[impact] ?? null;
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

/**
 * How far apart the two records of one incident may start. Most come in the same instant; those an
 * operator enters by hand come one after the other (the GI-636 closed at km 10 to 14 on 18 Dec 2026:
 * 21:05:39 one way, 21:06:07 the other).
 */
const TWINS_START_WITHIN_MS = 5 * 60_000;

/**
 * Everything that makes two records one incident, but their way and the moment they start: each
 * carriageway publishes the stretch from where it starts, so its kilometres in either order.
 */
function twinKey(p: Incident['properties']): string {
  const to = p.kmTo ?? p.kmFrom;
  return [
    p.type,
    p.detail,
    p.road,
    p.kmFrom === null ? null : Math.min(p.kmFrom, to!),
    p.kmFrom === null ? null : Math.max(p.kmFrom, to!),
    p.junction,
    p.trafficImpact,
    p.validUntil,
    p.upcoming,
  ].join('|');
}

/** Two records each way: their ways opposite, or neither known, and towards different places. */
function twins(a: Incident['properties'], b: Incident['properties']): boolean {
  const ways = new Set([a.travelDirection, b.travelDirection]);
  const opposite =
    (ways.has('INCREASING') && ways.has('DECREASING')) || (ways.size === 1 && ways.has('UNKNOWN'));
  return opposite && (a.direction ?? '').toUpperCase() !== (b.direction ?? '').toUpperCase();
}

export interface MergedIncidents {
  incidents: Incident[];
  /** For each record left out, the one that stands for both. */
  shownAs: ReadonlyMap<string, string>;
}

/** The records of a group that start within a few minutes of its first, each such run apart. */
function startingTogether(group: readonly Incident[]): Incident[][] {
  const runs: Incident[][] = [];
  const byStart = [...group].sort(
    (a, b) => Date.parse(a.properties.validFrom) - Date.parse(b.properties.validFrom),
  );
  for (const incident of byStart) {
    const run = runs.at(-1);
    const start = Date.parse(incident.properties.validFrom);
    if (run && start - Date.parse(run[0].properties.validFrom) <= TWINS_START_WITHIN_MS) {
      run.push(incident);
    } else {
      runs.push([incident]);
    }
  }
  return runs;
}

/**
 * The feed publishes some incidents once per carriageway: the same works, on the same kilometres,
 * from the same moment, with the same effect, one record each way. Shown twice they read as two works
 * where there is one, in both ways. Each such pair becomes its record with the lower id, said to be in
 * both ways, and the other is left out: the same one on every page, so that links between them hold.
 */
export function mergeBothWays(incidents: readonly Incident[]): MergedIncidents {
  const candidates = new Map<string, Incident[]>();
  for (const incident of incidents) {
    if (incident.properties.travelDirection !== 'BOTH') {
      const key = twinKey(incident.properties);
      candidates.set(key, [...(candidates.get(key) ?? []), incident]);
    }
  }
  const shownAs = new Map<string, string>();
  const merged = new Map<string, Incident>();
  for (const group of [...candidates.values()].flatMap(startingTogether)) {
    if (group.length !== 2 || !twins(group[0].properties, group[1].properties)) {
      continue;
    }
    const [kept, other] = [...group].sort((a, b) => a.id.localeCompare(b.id));
    merged.set(kept.id, {
      ...kept,
      properties: { ...kept.properties, travelDirection: 'BOTH', direction: 'AMBOS' },
    });
    shownAs.set(other.id, kept.id);
  }
  return {
    incidents: incidents
      .filter((incident) => !shownAs.has(incident.id))
      .map((incident) => merged.get(incident.id) ?? incident),
    shownAs,
  };
}

/**
 * Nothing gets through there, whatever the cause: an accident, an event or roadworks. A junction's
 * slip road that is closed leaves the road itself open.
 */
export function closesRoad(incident: Incident): boolean {
  return incident.properties.trafficImpact === 'impossible' && !incident.properties.junction;
}

/** Roadworks are many, planned and rarely news, unless they close the road. */
export function isNews(incident: Incident): boolean {
  return incident.properties.type !== 'ROADWORKS' || closesRoad(incident);
}

/** The kinds nobody plans the end of. Works and events end when their publisher says. */
export const UNPLANNED: readonly IncidentType[] = [
  'ACCIDENT',
  'BREAKDOWN',
  'OBSTRUCTION',
  'CONGESTION',
];

/**
 * Published this long, an accident, a breakdown, an obstacle or a queue may well be over: the
 * publisher withdraws some hours late. Of the 106 that cleared in production on 20 and 21 Dec 2026,
 * 71 went within two hours and 25 after four, 19 of those in the night's sweeps.
 */
export const LINGERS_AFTER_HOURS = 4;

/**
 * An unplanned incident published for hours, the road still open: it may already be over, so it is
 * said so and comes after the recent ones. Nothing is hidden; a closed road keeps its place.
 */
export function lingers(incident: Incident, now: number): boolean {
  const { type, upcoming, validFrom, validUntil } = incident.properties;
  return (
    UNPLANNED.includes(type) &&
    !upcoming &&
    !validUntil &&
    !closesRoad(incident) &&
    now - Date.parse(validFrom) > LINGERS_AFTER_HOURS * 3600_000
  );
}

/**
 * Puts what matters first: a closed road, then what is likely still there before what may be over,
 * then by type, within a type what holds traffic up, then the most recent. Lists fold past their first
 * cards, so the order decides what is seen at a glance.
 */
export function byImportanceAt(now: number): (a: Incident, b: Incident) => number {
  return (a, b) =>
    Number(closesRoad(b)) - Number(closesRoad(a)) ||
    Number(lingers(a, now)) - Number(lingers(b, now)) ||
    INCIDENT_TYPES[a.properties.type].rank - INCIDENT_TYPES[b.properties.type].rank ||
    Number(slowsTraffic(b)) - Number(slowsTraffic(a)) ||
    b.properties.validFrom.localeCompare(a.properties.validFrom);
}

function slowsTraffic(incident: Incident): boolean {
  return impactLevel(incident.properties.trafficImpact) === 'slow';
}

/** Cards a list of incidents shows before the rest fold away behind a button. */
const CARDS_SHOWN = 6;
/** One or two more are shown as well: a button to see them would save nothing. */
const WORTH_FOLDING = 3;

/**
 * How many incidents of a list show while it is folded: the first six of them, in the order of
 * importance they come in, and on to the last one that `always` shows. All of them, when folding
 * would hide only one or two.
 */
export function shownFolded(
  incidents: readonly Incident[],
  always: (incident: Incident) => boolean,
): number {
  const last = incidents.map(always).lastIndexOf(true);
  const shown = Math.max(CARDS_SHOWN, last + 1);
  return incidents.length - shown < WORTH_FOLDING ? incidents.length : shown;
}

/**
 * Feeds write place names in capitals ("VITORIA-GASTEIZ", "MALABRIGO (POR ZALLA)"); those are shown
 * in title case. Names already in mixed case are kept as published.
 */
export function placeName(name: string | null): string | null {
  if (!name || name.trim().length === 0 || name === 'Desconocida') {
    return null;
  }
  // The feed sometimes glues a bracket to the name before it: "KURTXES(BERANGO)".
  const spaced = name.replace(/(\S)\(/g, '$1 (').replace(/\)(\p{L})/gu, ') $1');
  if (spaced !== spaced.toUpperCase()) {
    return spaced;
  }
  return spaced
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

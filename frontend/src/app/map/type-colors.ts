import { IncidentType } from '../core/incidents';

/**
 * Map colours of each incident type, readable on both the light and the dark base map. The same
 * values are the --bd-type-* custom properties in styles.scss, used by the rest of the page.
 *
 * Four colours, not one per type: on a map any two can lie side by side, and no set of more than four
 * kept every pair apart, for normal vision and for the common colour blindnesses alike (the palette
 * validator of the data-visualisation guide, all pairs, on both base maps). So they say how a driver
 * is affected: red for what stops or slows traffic unforeseen, amber for planned roadworks, blue for
 * the weather, violet for events. Which incident it is, the icon says in cards and on the strip, and
 * the popup on the map.
 */
const UNFORESEEN = '#d32f2f';

export const TYPE_COLORS: Record<IncidentType, string> = {
  ACCIDENT: UNFORESEEN,
  CLOSURE: UNFORESEEN,
  BREAKDOWN: UNFORESEEN,
  OBSTRUCTION: UNFORESEEN,
  CONGESTION: UNFORESEEN,
  WEATHER: '#1e88e5',
  EVENT: '#8e24aa',
  ROADWORKS: '#c98a00',
  OTHER: '#757575',
};

import { IncidentType } from '../core/incidents';

/**
 * Map colours of each incident type, readable on both the light and the dark base map. The same
 * values are the --bd-type-* custom properties in styles.scss, used by the rest of the page.
 */
export const TYPE_COLORS: Record<IncidentType, string> = {
  ACCIDENT: '#e53935',
  CLOSURE: '#b71c1c',
  BREAKDOWN: '#fb8c00',
  OBSTRUCTION: '#f4511e',
  CONGESTION: '#d81b60',
  WEATHER: '#039be5',
  EVENT: '#8e24aa',
  ROADWORKS: '#f9a825',
  OTHER: '#757575',
};

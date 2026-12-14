import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Road } from '../api/models';
import { alertSummary } from '../core/alerts';
import { Formats } from '../core/format';
import { INCIDENT_TYPES, Incident, incidentDetail } from '../core/incidents';
import { IncidentStore } from '../core/incident-store';
import { currentLang, pagePath } from '../core/locale';
import { Now } from '../core/now';
import { roadSlug } from '../core/road-code';
import { weekdayNames } from '../core/history-charts';
import { Leg, Trip, tripStatus } from '../core/trips';
import { wayLabel } from '../core/ways';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/** A trip and how it is right now: its stretches, what is in force on them and what is coming. */
@Component({
  selector: 'bd-trip-card',
  imports: [Icon, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-card.html',
  styleUrl: './trip-card.scss',
})
export class TripCard {
  readonly trip = input.required<Trip>();
  /** Shows fewer incidents, for the home page. */
  readonly compact = input(false);
  /** The road catalogue, to name a one-way stretch after the town it heads for. */
  readonly roads = input<readonly Road[]>([]);

  private readonly store = inject(IncidentStore);
  private readonly now = inject(Now);
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);
  protected readonly loaded = this.store.loaded;

  private readonly towns = computed(
    () => new Map(this.roads().map((road) => [road.code, road.towns] as const)),
  );

  protected readonly status = computed(() =>
    tripStatus(this.trip(), this.store.inForce(), this.store.upcoming()),
  );
  /** The most important first; a whole motorway can have a dozen works on it. */
  protected readonly shown = computed(() => this.status().inForce.slice(0, this.compact() ? 3 : 6));
  protected readonly hidden = computed(() => this.status().inForce.length - this.shown().length);
  protected readonly worst = computed(() => this.status().inForce[0]?.properties.type ?? null);

  protected readonly statusText = computed(() => {
    const count = this.status().inForce.length;
    if (count === 0) {
      return $localize`:@@trip.clear:Nada en tu camino`;
    }
    return count === 1
      ? $localize`:@@trip.one:1 incidencia en tu camino`
      : $localize`:@@trip.many:${count}:count: incidencias en tu camino`;
  });

  private readonly weekdays = weekdayNames(this.lang);

  /** "lun–vie 07:00–09:30" when the trip has alerts. */
  protected readonly alertSummary = computed(() => {
    const alert = this.trip().alert;
    return alert ? alertSummary(alert, this.weekdays) : null;
  });

  protected legKm(leg: Leg): string | null {
    if (leg.from === null && leg.to === null) {
      return null;
    }
    if (leg.from !== null && leg.to !== null) {
      return this.formats.kmRange(leg.from, leg.to);
    }
    return leg.from !== null
      ? $localize`:@@trip.fromKm:desde el km ${this.formats.number(leg.from)}:km:`
      : $localize`:@@trip.toKm:hasta el km ${this.formats.number(leg.to!)}:km:`;
  }

  /** "Hacia Irun" for a stretch taken one way. */
  protected legWay(leg: Leg): string | null {
    return leg.direction ? wayLabel(leg.direction, this.towns().get(leg.road) ?? []) : null;
  }

  protected label(incident: Incident): string {
    return (
      incidentDetail(incident.properties.detail) ?? INCIDENT_TYPES[incident.properties.type].one
    );
  }

  protected icon(incident: Incident) {
    return INCIDENT_TYPES[incident.properties.type].icon;
  }

  protected km(incident: Incident): string | null {
    return this.formats.kmRange(incident.properties.kmFrom, incident.properties.kmTo);
  }

  protected since(incident: Incident): string {
    return this.formats.relativeTime(incident.properties.validFrom, this.now.value());
  }

  protected roadPath(road: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(road));
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  INCIDENT_TYPES,
  Incident,
  directionLabel,
  impactLevel,
  incidentDetail,
  placeName,
  trafficImpact,
} from '../core/incidents';
import { Formats } from '../core/format';
import { currentLang, pagePath } from '../core/locale';
import { Now } from '../core/now';
import { roadSlug } from '../core/road-code';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/** One incident: what, where, since when, and how traffic is affected. */
@Component({
  selector: 'bd-incident-card',
  imports: [Icon, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[id]': '"incident-" + incident().id',
    '[attr.data-type]': 'p().type',
    class: 'incident-card',
  },
  template: `
    <span class="type-icon" aria-hidden="true"><bd-icon [name]="type().icon" /></span>
    <div class="body">
      <p class="headline">
        <strong>{{ detail() ?? type().one }}</strong>
        @if (showRoad() && p().road; as road) {
          <a class="road" [routerLink]="'/' + roadPath(road)">
            <bd-road-badge [code]="road" />
          </a>
        }
        @if (km(); as km) {
          <span class="km">{{ km }}</span>
        }
        @if (fresh()) {
          <span class="fresh" i18n="@@incident.new">Nueva</span>
        }
      </p>
      <p class="where">
        @if (distance(); as distance) {
          <span class="distance">{{ distance }}</span>
        }
        @if (direction(); as direction) {
          <span>{{ direction }}</span>
        }
        @if (place(); as place) {
          <span>{{ place }}</span>
        }
      </p>
      <p class="when">
        @if (p().upcoming) {
          <span i18n="@@incident.starts">Empieza {{ formats.dateTime(p().validFrom) }}</span>
        } @else {
          <span i18n="@@incident.since">Desde {{ since() }}</span>
        }
        @if (p().validUntil; as until) {
          <span i18n="@@incident.until">hasta el {{ formats.date(until) }}</span>
        }
        @if (impact(); as impact) {
          <span class="impact" [attr.data-level]="impactLevel()">{{ impact }}</span>
        }
      </p>
    </div>
  `,
  styleUrl: './incident-card.scss',
})
export class IncidentCard {
  readonly incident = input.required<Incident>();
  /** Off on a road's own page, where the road is obvious. */
  readonly showRoad = input(true);
  /** How far it is from the visitor, already written: "a 2,4 km". */
  readonly distance = input<string | null>(null);

  private readonly now = inject(Now);
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  protected readonly p = computed(() => this.incident().properties);
  protected readonly type = computed(() => INCIDENT_TYPES[this.p().type]);
  protected readonly detail = computed(() => incidentDetail(this.p().detail));
  protected readonly km = computed(() => this.formats.kmRange(this.p().kmFrom, this.p().kmTo));
  protected readonly direction = computed(() => directionLabel(this.p().direction));
  protected readonly place = computed(() =>
    [placeName(this.p().municipality), placeName(this.p().province)]
      .filter((name) => name !== null)
      .join(', '),
  );
  protected readonly since = computed(() =>
    this.formats.relativeTime(this.p().validFrom, this.now.value()),
  );
  protected readonly impact = computed(() => trafficImpact(this.p().trafficImpact));
  /** Seen for the first time in the last quarter of an hour, and started recently too. */
  protected readonly fresh = computed(() => {
    const now = this.now.value();
    return (
      !this.p().upcoming &&
      now - Date.parse(this.p().firstSeenAt) < 15 * 60_000 &&
      now - Date.parse(this.p().validFrom) < 2 * 3600_000
    );
  });
  protected readonly impactLevel = computed(() => impactLevel(this.p().trafficImpact));

  protected roadPath(road: string): string {
    return pagePath('road', this.lang, roadSlug(road));
  }
}

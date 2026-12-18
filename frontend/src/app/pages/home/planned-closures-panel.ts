import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AgendaDay, daysShownFolded, localDay } from '../../core/agenda';
import { Formats } from '../../core/format';
import {
  INCIDENT_TYPES,
  Incident,
  directionLabel,
  incidentDetail,
  placeName,
} from '../../core/incidents';
import { currentLang, pagePath } from '../../core/locale';
import { roadSlug } from '../../core/road-code';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';

/**
 * The roads that are going to be closed, day by day: races and works their publishers announce ahead
 * and through which nothing will get. Each opens on its road's page, among what is coming there.
 */
@Component({
  selector: 'bd-planned-closures-panel',
  imports: [Icon, NgTemplateOutlet, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div id="closures-list" class="days">
      @for (day of shown(); track day.day) {
        <section [attr.aria-labelledby]="'closures-' + day.day">
          <h3 [id]="'closures-' + day.day">{{ dayName(day) }}</h3>
          <ul>
            @for (incident of day.closures; track incident.id) {
              <li>
                <!-- The spaces are kept (&ngsp;) for whoever hears the row read out: nothing draws them. -->
                <ng-template #row>
                  <time class="at" [attr.datetime]="incident.properties.validFrom">{{
                    formats.clock(incident.properties.validFrom)
                  }}</time>&ngsp;
                  <span class="about">
                    <span class="where">
                      @if (incident.properties.road; as road) {
                        <bd-road-badge [code]="road" />&ngsp;
                      }
                      @if (km(incident); as km) {
                        <span class="km">{{ km }}</span>
                      }
                    </span>
                    &ngsp;
                    <span class="what"
                      >{{ what(incident) }}
                      @if (until(incident); as until) {
                        <span class="until">· {{ until }}</span>
                      }
                    </span>
                  </span>
                </ng-template>
                @if (path(incident); as path) {
                  <a [routerLink]="path" [fragment]="'incident-' + incident.id">
                    <ng-container *ngTemplateOutlet="row" />
                    <bd-icon name="chevron-right" />
                  </a>
                } @else {
                  <span class="row"><ng-container *ngTemplateOutlet="row" /></span>
                }
              </li>
            }
          </ul>
        </section>
      }
    </div>
    @if (folded() > 0) {
      <button
        type="button"
        class="text-button more-cards"
        aria-controls="closures-list"
        [attr.aria-expanded]="unfolded()"
        (click)="unfolded.set(!unfolded())"
      >
        @if (unfolded()) {
          <span i18n="@@common.showLess">Ver menos</span>
        } @else {
          <span i18n="@@home.closuresMore">Ver {{ folded() }} cortes más</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 0.4rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-title-small);

      &::first-letter {
        text-transform: uppercase;
      }
    }
    .days,
    ul {
      display: grid;
      gap: 0.5rem;
    }
    .days {
      gap: 1rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a,
    .row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.55rem 0.5rem 0.55rem 0.75rem;
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-low);
      border: 1px solid var(--mat-sys-outline-variant);
      color: inherit;
      text-decoration: none;
    }
    a:hover,
    a:focus-visible {
      background: var(--mat-sys-surface-container);
    }
    .at {
      min-width: 2.75rem;
      font-family: var(--bd-font-condensed);
      font-weight: 700;
      font-size: 1.1rem;
      font-variant-numeric: tabular-nums;
    }
    .about {
      display: grid;
      gap: 0.1rem;
      min-width: 0;
    }
    .where {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
      font: var(--mat-sys-title-small);
    }
    .what {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    bd-road-badge {
      font-size: 0.85rem;
    }
    bd-icon {
      margin-left: auto;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PlannedClosuresPanel {
  readonly days = input.required<AgendaDay[]>();
  /** Whether the days past the first closures show: the page remembers it for the Back button. */
  readonly unfolded = model(false);

  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  private readonly kept = computed(() => daysShownFolded(this.days()));
  protected readonly shown = computed(() =>
    this.unfolded() ? this.days() : this.days().slice(0, this.kept()),
  );
  /** How many closures wait folded. */
  protected readonly folded = computed(() =>
    this.days()
      .slice(this.kept())
      .reduce((sum, day) => sum + day.closures.length, 0),
  );

  protected dayName(day: AgendaDay): string {
    switch (day.ahead) {
      case 0:
        return $localize`:@@agenda.today:Hoy`;
      case 1:
        return $localize`:@@agenda.tomorrow:Mañana`;
      default:
        return this.formats.weekDay(day.day);
    }
  }

  protected km(incident: Incident): string | null {
    return this.formats.kmRange(incident.properties.kmFrom, incident.properties.kmTo);
  }

  /** "Prueba ciclista · Erandio": what closes the road, and where or which way. */
  protected what(incident: Incident): string {
    const { type, detail, municipality, direction } = incident.properties;
    const where = placeName(municipality) ?? directionLabel(direction);
    const what = incidentDetail(detail) ?? INCIDENT_TYPES[type].one;
    return where ? `${what} · ${where}` : what;
  }

  /**
   * "hasta las 06:00" the same day, "hasta el 21 dic" a later one; nothing when the publisher gives
   * only the moment it starts, as it does for races.
   */
  protected until(incident: Incident): string | null {
    const { validFrom, validUntil } = incident.properties;
    if (!validUntil || Date.parse(validUntil) <= Date.parse(validFrom)) {
      return null;
    }
    if (localDay(Date.parse(validUntil)) === localDay(Date.parse(validFrom))) {
      const time = this.formats.clock(validUntil);
      return $localize`:@@agenda.untilTime:hasta las ${time}:time:`;
    }
    const date = this.formats.date(validUntil);
    return $localize`:@@agenda.untilDay:hasta el ${date}:date:`;
  }

  protected path(incident: Incident): string | null {
    const road = incident.properties.road;
    return road ? '/' + pagePath('road', this.lang, roadSlug(road)) : null;
  }
}

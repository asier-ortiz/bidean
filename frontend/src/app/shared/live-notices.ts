import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { IncidentClearedMessage, IncidentOpenedMessage } from '../api/models';
import { Formats } from '../core/format';
import { INCIDENT_TYPES, IncidentType } from '../core/incidents';
import { IncidentStore } from '../core/incident-store';
import { LiveUpdates } from '../core/live';
import { currentLang, pagePath } from '../core/locale';
import { roadSlug } from '../core/road-code';
import { Trip, Trips, onLeg } from '../core/trips';
import { Icon } from './icon';

interface Notice {
  id: number;
  type: IncidentType | null;
  text: string;
  road: string | null;
}

/** Started earlier than this and it is not news: after a deployment every incident is "opened". */
const NEWS_WINDOW_MS = 60 * 60_000;
/** Starting later than this, it is an announcement (works, a race next week), not news from the road. */
const ANNOUNCED_AHEAD_MS = 5 * 60_000;
const SHOWN_FOR_MS = 20_000;
const MAX_SHOWN = 3;

/**
 * Says so, on whatever page is open, when an incident appears on one of the visitor's trips or one
 * on them clears. Roadworks are left out: they are planned and seldom news.
 */
@Component({
  selector: 'bd-live-notices',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="notices" aria-live="polite">
      @for (notice of notices(); track notice.id) {
        <div class="notice" [attr.data-type]="notice.type" [class.cleared]="!notice.type">
          <bd-icon [name]="notice.type ? 'warning' : 'check-circle'" />
          @if (notice.road) {
            <a [routerLink]="roadPath(notice.road)" (click)="dismiss(notice.id)">{{
              notice.text
            }}</a>
          } @else {
            <span>{{ notice.text }}</span>
          }
          <button
            type="button"
            class="icon-button"
            (click)="dismiss(notice.id)"
            i18n-aria-label="@@notice.close"
            aria-label="Cerrar aviso"
          >
            <bd-icon name="close" />
          </button>
        </div>
      }
    </div>
  `,
  styleUrl: './live-notices.scss',
})
export class LiveNotices {
  private readonly trips = inject(Trips);
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);
  private sequence = 0;

  /** Incidents seen on a trip during this visit, so that their clearance can be announced. */
  private readonly onTrips = new Map<string, Trip>();

  protected readonly notices = signal<Notice[]>([]);

  constructor() {
    const store = inject(IncidentStore);
    effect(() => {
      for (const trip of this.trips.list()) {
        for (const incident of store.inForce()) {
          if (trip.legs.some((leg) => onLeg(leg, incident))) {
            this.onTrips.set(incident.id, trip);
          }
        }
      }
    });

    inject(LiveUpdates)
      .messages.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((message) => {
        if (message.kind === 'incident-opened') {
          this.opened(message);
        } else if (message.kind === 'incident-cleared') {
          this.cleared(message);
        }
      });
  }

  protected dismiss(id: number): void {
    this.notices.update((notices) => notices.filter((notice) => notice.id !== id));
  }

  protected roadPath(road: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(road));
  }

  private opened(message: IncidentOpenedMessage): void {
    const age = Date.now() - Date.parse(message.validFrom);
    if (message.type === 'ROADWORKS' || age > NEWS_WINDOW_MS || age < -ANNOUNCED_AHEAD_MS) {
      return;
    }
    const incident = {
      properties: {
        road: message.road,
        kmFrom: message.kmFrom,
        kmTo: message.kmTo,
        travelDirection: message.travelDirection,
      },
    } as Parameters<typeof onLeg>[1];
    const trip = this.trips
      .list()
      .find((candidate) => candidate.legs.some((leg) => onLeg(leg, incident)));
    if (!trip) {
      return;
    }
    this.onTrips.set(message.id, trip);
    const where = [message.road, this.formats.kmRange(message.kmFrom, message.kmTo)]
      .filter((part) => part)
      .join(' ');
    this.show({
      type: message.type,
      road: message.road,
      text: $localize`:@@notice.opened:${INCIDENT_TYPES[message.type].one}:type: en ${where}:where: · ${trip.name}:trip:`,
    });
  }

  private cleared(message: IncidentClearedMessage): void {
    const trip = this.onTrips.get(message.id);
    if (!trip || message.type === 'ROADWORKS') {
      return;
    }
    this.onTrips.delete(message.id);
    this.show({
      type: null,
      road: message.road,
      text: $localize`:@@notice.cleared:Despejado: ${INCIDENT_TYPES[message.type].one}:type: en ${message.road ?? ''}:road: · ${trip.name}:trip:`,
    });
  }

  private show(notice: Omit<Notice, 'id'>): void {
    const id = ++this.sequence;
    this.notices.update((notices) => [...notices, { ...notice, id }].slice(-MAX_SHOWN));
    setTimeout(() => this.dismiss(id), SHOWN_FOR_MS);
  }
}

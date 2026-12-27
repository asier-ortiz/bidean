import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { oldSnapshot, snapshotUrl } from '../core/camera-snapshots';
import { localDay } from '../core/agenda';
import { NearCamera } from '../core/nearby';
import {
  INCIDENT_TYPES,
  Incident,
  LINGERS_AFTER_HOURS,
  directionLabel,
  impactLevel,
  incidentDetail,
  lingers,
  placeName,
  trafficImpact,
} from '../core/incidents';
import { Formats } from '../core/format';
import { currentLang, pagePath } from '../core/locale';
import { Now } from '../core/now';
import { roadSlug } from '../core/road-code';
import { TypicalDurations, durationOutlook } from '../core/typical-durations';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';
import { ShareButton } from './share-button';

/**
 * One incident: what, where, since when, and how traffic is affected. The whole card opens it on its
 * road's page, where it is shown in place: on the strip, on the map and through the nearest camera.
 * There, pressed again or closed by its cross, it goes back to being one of the list.
 */
@Component({
  selector: 'bd-incident-card',
  imports: [Icon, NgTemplateOutlet, RoadBadge, RouterLink, ShareButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[id]': 'anchor()',
    '[attr.data-type]': 'p().type',
    '[class.focused]': 'focused()',
    '[class.lingering]': 'lingering()',
    class: 'incident-card',
  },
  template: `
    <span class="type-icon" aria-hidden="true"><bd-icon [name]="type().icon" /></span>
    <div class="body">
      <p class="headline">
        <ng-template #title>
          <strong>{{ detail() ?? type().one }}</strong>
          @if (showRoad() && p().road; as road) {
            <bd-road-badge [code]="road" />
          }
          @if (km(); as km) {
            <span class="km">{{ km }}</span>
          }
        </ng-template>
        @if (path(); as path) {
          <!--
            On the road's own page only the fragment changes, and the page brings the card into view.
            Pressed again there, the card in focus lets go of it: the link leads to the page alone.
          -->
          <a
            class="title open"
            [routerLink]="path"
            [fragment]="focused() ? undefined : anchor()"
            [scroll]="showRoad() ? undefined : 'manual'"
            [attr.aria-current]="focused() ? 'true' : null"
          >
            <ng-container *ngTemplateOutlet="title" />
          </a>
        } @else {
          <span class="title"><ng-container *ngTemplateOutlet="title" /></span>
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
          <span i18n="@@incident.starts">Empieza el {{ formats.dateTime(p().validFrom) }}</span>
        } @else {
          <span i18n="@@incident.since">Desde {{ since() }}</span>
        }
        @if (p().validUntil; as until) {
          <span i18n="@@incident.until">hasta el {{ formats.date(until) }}</span>
        }
        @if (lingering()) {
          <!-- Bidean's own reading, not the publisher's: the title says why. -->
          <span class="maybe-over" [attr.title]="maybeOverWhy" i18n="@@incident.maybeOver"
            >Puede que ya esté resuelta</span
          >
        } @else if (outlook(); as outlook) {
          <!-- Measured by Bidean, not said by the publisher: the title says over how many, and that
               what was measured is how long they stayed published. -->
          <span class="outlook" [attr.title]="outlookBasis()" i18n="@@incident.usuallyLasts"
            >Suelen durar {{ formats.duration(outlook.usualMinutes) }}</span
          >
        }
        @if (impact(); as impact) {
          <span class="impact" [attr.data-level]="impactLevel()">{{ impact }}</span>
        }
      </p>
      @if (focused() && path(); as path) {
        <div class="actions">
          <!-- In place on its road's page, where its address is: to send it to someone on their way. -->
          <bd-share-button
            [title]="shareTitle()"
            [text]="shareText()"
            [fragment]="anchor()"
            i18n-label="@@incident.share"
            label="Compartir esta incidencia"
          />
          @if (mapBelow() && incident().geometry) {
            <!-- Where the map lies under the list, a screen or two away: the way down to it. -->
            <button type="button" class="to-map" (click)="mapRequested.emit()">
              <bd-icon name="map" />
              <span i18n="@@incident.toMap">Ver en el mapa</span>
            </button>
          }
        </div>
        <a
          class="unfocus"
          [routerLink]="path"
          scroll="manual"
          i18n-aria-label="@@incident.unfocus"
          aria-label="Quitar la selección"
          i18n-title="@@incident.unfocus"
          title="Quitar la selección"
        >
          <bd-icon name="close" />
        </a>
      }
      @if (camera(); as near) {
        <!-- Named by what it shows, as it reads, with what pressing it does said after. -->
        <button type="button" class="camera" (click)="cameraOpened.emit(near.camera.id)">
          @if (cameraImage(near); as src) {
            @if (brokenCamera() !== near.camera.id) {
              <img [src]="src" alt="" decoding="async" (error)="brokenCamera.set(near.camera.id)" />
            } @else {
              <span class="missing" i18n="@@cameras.unavailable">Imagen no disponible</span>
            }
          }
          <!-- The camera of the road nearest to the incident, within a few kilometres: said so. -->
          <!-- The spaces are kept (&ngsp;) for whoever hears the button read out: nothing draws them. -->
          <span class="camera-caption">
            <bd-icon name="videocam" />
            <span i18n="@@incident.camera.nearest">Cámara más cercana:</span>&ngsp;
            <strong>{{ near.camera.properties.name }}</strong>&ngsp;
            <span class="camera-distance">{{ cameraDistance(near) }}</span>&ngsp;
            @if (cameraAge(near); as age) {
              <span class="camera-age" [class.old]="oldCamera(near)" i18n="@@incident.camera.age"
                >· imagen de {{ age }}</span
              >
            }
            <span class="visually-hidden" i18n="@@incident.camera.enlarge">. Ampliar</span>
          </span>
        </button>
      }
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
  /** The one the road's page shows in place, as its URL says. */
  readonly focused = input(false);
  /** The nearest camera, shown in the card while it is focused. */
  readonly camera = input<NearCamera | null>(null);

  /**
   * Whether the page has a map that may lie out of sight under its list, as a road's page has on a
   * phone: the card in focus then offers the way to it. The page's layout hides the offer where the
   * map stays beside the list (`--bd-map-jump`).
   */
  readonly mapBelow = input(false);

  /** The camera in the card was pressed, to see it larger. */
  readonly cameraOpened = output<string>();
  /** The card in focus asks to be shown on the page's map. */
  readonly mapRequested = output<void>();

  private readonly now = inject(Now);
  private readonly typical = inject(TypicalDurations);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  protected readonly p = computed(() => this.incident().properties);
  protected readonly type = computed(() => INCIDENT_TYPES[this.p().type]);
  protected readonly detail = computed(() => incidentDetail(this.p().detail));
  protected readonly km = computed(() => this.formats.place(this.p()));
  protected readonly direction = computed(() => directionLabel(this.p().direction));
  protected readonly place = computed(() =>
    [placeName(this.p().municipality), placeName(this.p().province)]
      .filter((name) => name !== null)
      .join(', '),
  );
  protected readonly since = computed(() =>
    this.formats.relativeTime(this.p().validFrom, this.now.value()),
  );
  protected readonly impact = computed(() => trafficImpact(this.incident()));
  /** Unplanned and published for hours: it may already be over, and the card says so. */
  protected readonly lingering = computed(() => lingers(this.incident(), this.now.value()));
  protected readonly maybeOverWhy = $localize`:@@incident.maybeOverWhy:Lleva más de ${LINGERS_AFTER_HOURS}:hours: h publicada, y la fuente oficial a veces retira tarde las que ya se han resuelto.`;
  /** How long its kind usually stays published, while that can be said. */
  protected readonly outlook = computed(() =>
    durationOutlook(this.incident(), this.typical.byType().get(this.p().type)),
  );
  /** Where the figure comes from, for whoever hovers it. */
  protected readonly outlookBasis = computed(() => {
    const measured = this.outlook()?.measured;
    if (!measured) {
      return null;
    }
    const count = this.formats.amount(measured.incidents);
    const half = this.formats.duration(measured.medianMinutes);
    return $localize`:@@incident.outlookBasis:De ${count}:count: incidencias de este tipo, la mitad dejaron de publicarse antes de ${half}:half:. Es cuándo las retira la fuente oficial, que no siempre es cuándo se despeja la vía.`;
  });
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

  /** Its fragment on the road's page, and the card's id there. */
  protected readonly anchor = computed(() => `incident-${this.incident().id}`);
  /** Its road's page; none for the few incidents the feed gives no road. */
  protected readonly path = computed(() => {
    const road = this.p().road;
    return road ? '/' + pagePath('road', this.lang, roadSlug(road)) : null;
  });

  /** "Colisión por alcance en la N-634": what sharing it calls it. */
  protected readonly shareTitle = computed(() => {
    const what = this.detail() ?? this.type().one;
    const road = this.p().road;
    return road ? $localize`:@@incident.shareTitle:${what}:what: en la ${road}:road:` : what;
  });
  /**
   * The message that goes with the link: where, since when by the clock (it will be read later) and
   * how traffic is affected.
   */
  protected readonly shareText = computed(() => {
    const from = this.p().validFrom;
    const today = localDay(Date.parse(from)) === localDay(this.now.value());
    const at = today ? this.formats.clock(from) : this.formats.dateTime(from);
    const started = this.p().upcoming
      ? $localize`:@@incident.starts:Empieza el ${this.formats.dateTime(from)}:INTERPOLATION:`
      : $localize`:@@incident.startedAt:Inicio: ${at}:at:`;
    return [this.shareTitle(), this.km(), this.place(), this.impact(), started]
      .filter((part) => !!part)
      .join(' · ');
  });

  protected readonly brokenCamera = signal<string | null>(null);

  /** The latest snapshot, fetched again when there is a new one; none on the server. */
  protected cameraImage(near: NearCamera): string | null {
    return this.browser ? snapshotUrl(near.camera, this.now.value()) : null;
  }

  /** "hace 3 min", while the snapshot's time is known. */
  protected cameraAge(near: NearCamera): string | null {
    const at = near.camera.properties.imageAt;
    return at && this.browser ? this.formats.relativeTime(at, this.now.value()) : null;
  }

  protected oldCamera(near: NearCamera): boolean {
    return oldSnapshot(near.camera, this.now.value());
  }

  protected cameraDistance(near: NearCamera): string {
    return near.distance < 100
      ? $localize`:@@incident.camera.here:en el mismo punto`
      : $localize`:@@incident.camera.distance:a ${this.formats.distance(near.distance)}:distance:`;
  }
}

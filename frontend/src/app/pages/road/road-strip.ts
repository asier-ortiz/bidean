import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FeatureCameraProperties } from '../../api/models';
import { Formats } from '../../core/format';
import {
  INCIDENT_TYPES,
  Incident,
  IncidentType,
  ROAD_CLOSED,
  closesRoad,
} from '../../core/incidents';
import { currentLang } from '../../core/locale';
import { Icon } from '../../shared/icon';
import { IconName } from '../../shared/icons';
import { Cluster, layoutStrip } from './strip-layout';

interface IncidentItem {
  id: string;
  from: number;
  to: number | null;
  type: IncidentType;
  rank: number;
  icon: IconName;
  label: string;
  /** Nothing gets through: the no-entry sign for a pin and a dashed stretch, as on the map. */
  closed: boolean;
  /** Announced and not started: a hollow pin, as its ring on the map. */
  upcoming: boolean;
}

interface CameraItem {
  id: string;
  from: number;
  to: null;
  label: string;
}

/** Room a marker needs, in pixels, before it is merged with its neighbour. */
const MARKER_PX = 34;

/** A marker of several, opened: what it holds, to pick one. */
interface OpenedMarker {
  kind: 'incidents' | 'cameras';
  /** The marker, by its first item. */
  key: string;
  left: number;
  items: {
    id: string;
    label: string;
    icon: IconName;
    type: IncidentType | null;
    closed: boolean;
  }[];
}

/**
 * The road drawn as a strip of asphalt from its first to its last known kilometre, with every
 * incident where it is and the cameras along it. Built with HTML rather than SVG so that text stays
 * readable at any width. Markers that would overlap at the strip's width merge into one with a count;
 * pressing it lists what it holds, to pick one.
 */
@Component({
  selector: 'bd-road-strip',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'closeFromOutside($event)',
    '(document:keydown.escape)': 'opened.set(null)',
  },
  templateUrl: './road-strip.html',
  styleUrl: './road-strip.scss',
})
export class RoadStrip {
  readonly kmFrom = input.required<number>();
  readonly kmTo = input.required<number>();
  readonly incidents = input<Incident[]>([]);
  readonly cameras = input<FeatureCameraProperties[]>([]);
  /** The incident the page shows in place: its marker stands out. */
  readonly focused = input<string | null>(null);

  /** The incident picked on the strip: a marker of one, or one of a marker of several. */
  readonly incidentsSelected = output<string[]>();
  readonly cameraSelected = output<string>();

  /** The marker of several whose list is open, if any. */
  protected readonly opened = signal<OpenedMarker | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);
  /** Measured in the browser; the server lays the strip out for a typical desktop width. */
  private readonly width = signal(900);

  protected readonly layout = computed(() => {
    const incidents: IncidentItem[] = this.incidents()
      .filter((incident) => incident.properties.kmFrom !== null)
      .map((incident) => {
        const type = INCIDENT_TYPES[incident.properties.type];
        const km = this.formats.place(incident.properties);
        const upcoming = incident.properties.upcoming;
        // A road announced to close is not closed yet.
        const closed = closesRoad(incident) && !upcoming;
        const what = closed
          ? `${ROAD_CLOSED}, ${type.one.toLocaleLowerCase(this.lang)}, ${km}`
          : `${type.one}, ${km}`;
        return {
          id: incident.id,
          from: incident.properties.kmFrom!,
          to: incident.properties.kmTo,
          type: incident.properties.type,
          rank: type.rank,
          icon: type.icon,
          // What closes it after the fact that it is closed: "Carretera cortada, obras, km 2–3".
          label: upcoming ? $localize`:@@strip.upcoming:Programada: ${what}:incident:` : what,
          closed,
          upcoming,
        };
      });
    const cameras: CameraItem[] = this.cameras()
      .filter((camera) => camera.properties.km !== null)
      .map((camera) => ({
        id: camera.id,
        from: camera.properties.km!,
        to: null,
        label: `${camera.properties.name}, km ${this.formats.number(camera.properties.km!)}`,
      }));
    const room = (MARKER_PX / Math.max(this.width(), 1)) * 100;
    return layoutStrip(this.kmFrom(), this.kmTo(), incidents, cameras, room);
  });

  /** Incidents published without a kilometre cannot be drawn; the strip says how many. */
  protected readonly unplacedNote = computed(() => {
    const count = this.incidents().filter((incident) => incident.properties.kmFrom === null).length;
    if (count === 0) {
      return null;
    }
    return count === 1
      ? $localize`:@@strip.unplaced.one:Una incidencia no indica kilómetro y no aparece en el recorrido.`
      : $localize`:@@strip.unplaced.many:${count}:count: incidencias no indican kilómetro y no aparecen en el recorrido.`;
  });

  constructor() {
    const host = this.host;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(([entry]) => this.width.set(entry.contentRect.width));
      observer.observe(host.nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /**
   * The most serious incident of a marker gives it its icon and colour: a closed road before all,
   * and what is in force before what is only announced.
   */
  protected lead(cluster: Cluster<IncidentItem>): IncidentItem {
    const before = (a: IncidentItem, b: IncidentItem) =>
      a.upcoming !== b.upcoming ? b.upcoming : a.closed !== b.closed ? a.closed : a.rank < b.rank;
    return cluster.items.reduce((lead, item) => (before(item, lead) ? item : lead));
  }

  protected describe(cluster: Cluster<IncidentItem | CameraItem>): string {
    const labels = cluster.items.map((item) => item.label).join('; ');
    return cluster.items.length > 1
      ? $localize`:@@strip.cluster:${cluster.items.length}:count: en este punto: ${labels}:labels:`
      : labels;
  }

  protected holdsFocus(cluster: Cluster<IncidentItem>): boolean {
    const focused = this.focused();
    return focused !== null && cluster.items.some((item) => item.id === focused);
  }

  /** One incident is picked at once; several are listed, along the road, to pick one. */
  protected pressIncidents(cluster: Cluster<IncidentItem>): void {
    if (cluster.items.length === 1) {
      this.opened.set(null);
      this.incidentsSelected.emit([cluster.items[0].id]);
      return;
    }
    this.toggle({
      kind: 'incidents',
      key: cluster.items[0].id,
      left: cluster.left,
      items: [...cluster.items]
        .sort((a, b) => a.from - b.from)
        .map((item) => ({
          id: item.id,
          label: item.label,
          icon: item.icon,
          type: item.type,
          closed: item.closed,
        })),
    });
  }

  protected pressCameras(cluster: Cluster<CameraItem>): void {
    if (cluster.items.length === 1) {
      this.opened.set(null);
      this.cameraSelected.emit(cluster.items[0].id);
      return;
    }
    this.toggle({
      kind: 'cameras',
      key: cluster.items[0].id,
      left: cluster.left,
      items: [...cluster.items]
        .sort((a, b) => a.from - b.from)
        .map((item) => ({
          id: item.id,
          label: item.label,
          icon: 'videocam',
          type: null,
          closed: false,
        })),
    });
  }

  protected pick(kind: OpenedMarker['kind'], id: string): void {
    this.opened.set(null);
    if (kind === 'incidents') {
      this.incidentsSelected.emit([id]);
    } else {
      this.cameraSelected.emit(id);
    }
  }

  protected isOpen(
    kind: OpenedMarker['kind'],
    cluster: Cluster<IncidentItem | CameraItem>,
  ): boolean {
    const opened = this.opened();
    return opened?.kind === kind && opened.key === cluster.items[0].id;
  }

  /** A press anywhere else on the page closes the list. */
  protected closeFromOutside(event: Event): void {
    if (this.opened() && !this.host.nativeElement.contains(event.target as Node)) {
      this.opened.set(null);
    }
  }

  private toggle(marker: OpenedMarker): void {
    this.opened.update((opened) =>
      opened?.kind === marker.kind && opened.key === marker.key ? null : marker,
    );
  }

  protected km(value: number): string {
    return this.formats.number(value);
  }
}

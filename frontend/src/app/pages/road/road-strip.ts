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
import { INCIDENT_TYPES, Incident, IncidentType } from '../../core/incidents';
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
}

interface CameraItem {
  id: string;
  from: number;
  to: null;
  label: string;
}

/** Room a marker needs, in pixels, before it is merged with its neighbour. */
const MARKER_PX = 34;

/**
 * The road drawn as a strip of asphalt from its first to its last known kilometre, with every
 * incident where it is and the cameras along it. Built with HTML rather than SVG so that text stays
 * readable at any width; nearby markers merge into one with a count.
 */
@Component({
  selector: 'bd-road-strip',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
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

  /** The incidents behind the marker that was pressed. */
  readonly incidentsSelected = output<string[]>();
  readonly cameraSelected = output<string>();

  private readonly formats = new Formats(currentLang());
  /** Measured in the browser; the server lays the strip out for a typical desktop width. */
  private readonly width = signal(900);

  protected readonly layout = computed(() => {
    const incidents: IncidentItem[] = this.incidents()
      .filter((incident) => incident.properties.kmFrom !== null)
      .map((incident) => {
        const type = INCIDENT_TYPES[incident.properties.type];
        const km = this.formats.kmRange(incident.properties.kmFrom, incident.properties.kmTo);
        return {
          id: incident.id,
          from: incident.properties.kmFrom!,
          to: incident.properties.kmTo,
          type: incident.properties.type,
          rank: type.rank,
          icon: type.icon,
          label: `${type.one}, ${km}`,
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
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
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

  /** The most serious incident of a marker gives it its icon and colour. */
  protected lead(cluster: Cluster<IncidentItem>): IncidentItem {
    return cluster.items.reduce((lead, item) => (item.rank < lead.rank ? item : lead));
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

  protected ids(cluster: Cluster<IncidentItem>): string[] {
    return cluster.items.map((item) => item.id);
  }

  protected km(value: number): string {
    return this.formats.number(value);
  }
}

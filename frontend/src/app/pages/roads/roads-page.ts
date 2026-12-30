import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { IncidentStore } from '../../core/incident-store';
import { INCIDENT_TYPES, Incident, closesRoad, trafficImpact } from '../../core/incidents';
import { currentLang, pagePath } from '../../core/locale';
import { pageMemory } from '../../core/page-memory';
import { RoadCatalogue } from '../../core/road-catalogue';
import { RoadMatch, matchRoads, roadEnds } from '../../core/road-finder';
import { RoadGroup, roadGroup, roadSlug } from '../../core/road-code';
import { Seo } from '../../core/seo';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';

/** What the visitor changed on the page, which Back brings back. */
interface PageState {
  query: string;
  open: Partial<Record<RoadGroup, boolean>>;
}

/** What is in force on a road, for its row: the gravest thing and how many more there are. */
interface RoadState {
  worst: Incident;
  more: number;
  /** Nothing gets through somewhere on it. */
  cut: boolean;
}

interface Group {
  id: RoadGroup;
  name: string;
  /** The networks most people drive, with few roads each, start open; the provinces' long lists closed. */
  open: boolean;
  matches: RoadMatch[];
  /** How many of its roads are cut: said beside its name, where a folded group says nothing else. */
  cut: number;
}

const GROUPS: readonly Omit<Group, 'matches' | 'cut'>[] = [
  {
    id: 'motorway',
    name: $localize`:@@roads.group.motorway:Autopistas y autovías`,
    open: true,
  },
  { id: 'national', name: $localize`:@@roads.group.national:Carreteras nacionales`, open: true },
  { id: 'araba', name: $localize`:@@roads.group.araba:Carreteras de Álava`, open: false },
  { id: 'bizkaia', name: $localize`:@@roads.group.bizkaia:Carreteras de Bizkaia`, open: false },
  { id: 'gipuzkoa', name: $localize`:@@roads.group.gipuzkoa:Carreteras de Gipuzkoa`, open: false },
  { id: 'other', name: $localize`:@@roads.group.other:Otras carreteras`, open: false },
];

/**
 * Every road Bidean knows, by network, with the towns at its ends: for finding a road without knowing
 * its code, and a link to every road page for search engines. A road with something in force says the
 * gravest thing on it, and a cut road that it is cut: a count alone told a closed road from roadworks
 * on the hard shoulder no better than it told one road from another.
 */
@Component({
  selector: 'bd-roads-page',
  imports: [FollowButton, Icon, MatFormFieldModule, MatInputModule, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roads-page.html',
  styleUrl: './roads-page.scss',
})
export class RoadsPage {
  private readonly lang = currentLang();

  protected readonly catalogue = inject(RoadCatalogue);
  protected readonly roads = this.catalogue.list;
  protected readonly store = inject(IncidentStore);
  protected readonly types = INCIDENT_TYPES;

  /**
   * Each road with something in force, by its code. The store lists the gravest first, a cut road
   * before all else: a road's first is its gravest, and the road is cut if that one cuts it.
   */
  private readonly states = computed(() => {
    const states = new Map<string, RoadState>();
    for (const incident of this.store.inForce()) {
      const road = incident.properties.road;
      if (!road) {
        continue;
      }
      const state = states.get(road);
      if (state) {
        state.more++;
      } else {
        states.set(road, { worst: incident, more: 0, cut: closesRoad(incident) });
      }
    }
    return states;
  });

  private readonly memory = pageMemory<PageState>('bideanRoads');

  protected readonly query = signal(this.memory.saved?.query ?? '');
  protected readonly filtering = computed(() => this.query().trim() !== '');
  /** The groups the visitor opened or closed; the others are as they start. */
  private readonly open = signal<PageState['open']>(this.memory.saved?.open ?? {});

  /** Matches keep the catalogue's natural order within each group: A-1, A-8, A-15… */
  protected readonly groups = computed<Group[]>(() => {
    const matches = this.filtering()
      ? matchRoads(this.roads(), this.query())
      : this.roads().map((road) => ({ road, town: null }));
    const order = new Map(this.roads().map((road, index) => [road.code, index]));
    const states = this.states();
    return GROUPS.map((group) => {
      const inGroup = matches
        .filter((match) => roadGroup(match.road.code) === group.id)
        .sort((a, b) => (order.get(a.road.code) ?? 0) - (order.get(b.road.code) ?? 0));
      return {
        ...group,
        matches: inGroup,
        cut: inGroup.filter((match) => states.get(match.road.code)?.cut).length,
      };
    }).filter((group) => group.matches.length > 0);
  });

  protected readonly ends = roadEnds;
  protected readonly impact = trafficImpact;

  /** What is in force on the road; null when nothing is, and until the incidents have come. */
  protected state(code: string): RoadState | null {
    return this.states().get(code) ?? null;
  }

  constructor() {
    this.memory.keep(() => ({ query: this.query(), open: this.open() }));
    inject(Seo).update({
      page: 'roads',
      title: $localize`:@@roads.title:Todas las carreteras`,
      description: $localize`:@@roads.description:Las carreteras de Euskadi con incidencias o cámaras de tráfico, por red, con las localidades de sus extremos: autopistas, nacionales y las de Álava, Bizkaia y Gipuzkoa.`,
    });
  }

  protected isOpen(group: Group): boolean {
    return this.filtering() || (this.open()[group.id] ?? group.open);
  }

  protected toggled(group: Group, event: Event): void {
    const open = (event.target as HTMLDetailsElement).open;
    if (!this.filtering() && open !== this.isOpen(group)) {
      this.open.update((groups) => ({ ...groups, [group.id]: open }));
    }
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }
}

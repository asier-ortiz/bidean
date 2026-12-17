import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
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

interface Group {
  id: RoadGroup;
  name: string;
  /** The networks most people drive, with few roads each, start open; the provinces' long lists closed. */
  open: boolean;
  matches: RoadMatch[];
}

const GROUPS: readonly Omit<Group, 'matches'>[] = [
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
 * its code, and a link to every road page for search engines.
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
    return GROUPS.map((group) => ({
      ...group,
      matches: matches
        .filter((match) => roadGroup(match.road.code) === group.id)
        .sort((a, b) => (order.get(a.road.code) ?? 0) - (order.get(b.road.code) ?? 0)),
    })).filter((group) => group.matches.length > 0);
  });

  protected readonly ends = roadEnds;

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

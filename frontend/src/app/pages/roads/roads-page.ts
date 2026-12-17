import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Api } from '../../api/api';
import { roads } from '../../api/fn/roads/roads';
import { currentLang, pagePath } from '../../core/locale';
import { RoadMatch, matchRoads, roadEnds } from '../../core/road-finder';
import { RoadGroup, roadGroup, roadSlug } from '../../core/road-code';
import { Seo } from '../../core/seo';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';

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
  private readonly api = inject(Api);
  private readonly lang = currentLang();

  protected readonly roadList = rxResource({ stream: () => this.api.invoke(roads) });
  protected readonly roads = computed(() =>
    this.roadList.hasValue() ? this.roadList.value() : [],
  );

  protected readonly query = signal('');
  protected readonly filtering = computed(() => this.query().trim() !== '');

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
    inject(Seo).update({
      page: 'roads',
      title: $localize`:@@roads.title:Todas las carreteras`,
      description: $localize`:@@roads.description:Las carreteras de Euskadi con incidencias o cámaras de tráfico, por red, con las localidades de sus extremos: autopistas, nacionales y las de Álava, Bizkaia y Gipuzkoa.`,
    });
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }
}

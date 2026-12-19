import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RoadCatalogue } from '../../core/road-catalogue';
import { TownDirectory } from '../../core/towns';
import { RoadSearch } from '../../shared/road-search';

/**
 * What to do when the position does not come (refused, switched off, no signal): the search for a
 * town or a road, whose pages say what a place has around it. A part of its own so that the lists it
 * searches are fetched only when it shows: until then the page asks the server for nothing.
 */
@Component({
  selector: 'bd-search-instead',
  imports: [RoadSearch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p i18n="@@near.instead">Mientras tanto, busca tu localidad o tu carretera:</p>
    <bd-road-search [roads]="roads()" [towns]="towns.list()" [townsPending]="towns.pending()" />
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.6rem;
      max-width: 32rem;
    }
    p {
      margin: 0;
    }
  `,
})
export class SearchInstead {
  protected readonly roads = inject(RoadCatalogue).list;
  protected readonly towns = inject(TownDirectory);
}

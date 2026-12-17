import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { roads } from '../api/fn/roads/roads';
import { Road } from '../api/models';
import { reloadOnLiveRevision } from './live';

/**
 * Every road in the catalogue, shared by the pages that list or search them (home, all roads), so it
 * is fetched once: a page opened again, or reached with Back, shows its list at once and where it was
 * left. Its incident counts are reloaded when the live stream says they changed.
 */
@Injectable({ providedIn: 'root' })
export class RoadCatalogue {
  private readonly api = inject(Api);

  private readonly resource = rxResource({ stream: () => this.api.invoke(roads) });

  readonly error = computed(() => this.resource.error());
  readonly loaded = computed(() => this.resource.hasValue());
  readonly list = computed<Road[]>(() => (this.resource.hasValue() ? this.resource.value() : []));

  constructor() {
    reloadOnLiveRevision(() => this.resource.reload());
  }
}

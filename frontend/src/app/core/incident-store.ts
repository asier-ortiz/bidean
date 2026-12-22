import { Injectable, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { activeIncidents } from '../api/fn/incidents/active-incidents';
import { FeatureCollectionIncidentProperties } from '../api/models';
import { Incident, byImportanceAt, mergeBothWays } from './incidents';
import { reloadOnLiveRevision } from './live';
import { Now } from './now';

/**
 * Every active incident in the Basque Country, in force and announced, shared by the pages that show
 * more than one road (home, near) and reloaded when the live stream says it changed. An incident
 * published once per carriageway is one, in both ways.
 */
@Injectable({ providedIn: 'root' })
export class IncidentStore {
  private readonly api = inject(Api);
  private readonly now = inject(Now);

  private readonly resource = rxResource({
    stream: () => this.api.invoke(activeIncidents, { includeUpcoming: true }),
  });

  readonly error = computed(() => this.resource.error());
  readonly loaded = computed(() => this.resource.hasValue());

  private readonly all = computed<Incident[]>(
    () => mergeBothWays(this.resource.hasValue() ? this.resource.value().features : []).incidents,
  );

  /** In force now, most important first. */
  readonly inForce = computed(() =>
    this.all()
      .filter((incident) => !incident.properties.upcoming)
      .sort(byImportanceAt(this.now.value())),
  );

  /** Announced and not started yet, soonest first. */
  readonly upcoming = computed(() =>
    this.all()
      .filter((incident) => incident.properties.upcoming)
      .sort((a, b) => a.properties.validFrom.localeCompare(b.properties.validFrom)),
  );

  /** In force, as a collection for the map; null until loaded. */
  readonly inForceCollection = computed<FeatureCollectionIncidentProperties | null>(() =>
    this.loaded() ? { type: 'FeatureCollection', features: this.inForce() } : null,
  );

  constructor() {
    reloadOnLiveRevision(() => this.resource.reload());
  }
}

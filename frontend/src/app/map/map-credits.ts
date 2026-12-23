import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Who the map is by, in a line under it. The OpenStreetMap Foundation's attribution guidelines
 * (1.5.2, interactive maps) ask for the credit in a corner of the map or adjacent to it. In a corner
 * it has to be seen as the map loads and may fold only after five seconds or a touch, which had a box
 * open over every map and shut again; a credit only on an "about" page is not allowed for a map.
 * Under the map it is always in sight and never in the way. OpenFreeMap asks for these three names,
 * each a link.
 *
 * The picture under the marks has an author of its own, named while it is on the map. The aerial
 * photo is the Basque Government's, which asks to be named where it can be seen as "Eusko Jaurlaritza
 * / Gobierno Vasco. geoEuskadi"; the satellite picture is served by the Instituto Geográfico
 * Nacional, whose service gives "CC BY 4.0 scne.es" as its terms. The names drawn over either are
 * still the base map's, so its credit stays.
 */
@Component({
  selector: 'bd-map-credits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (picture()) {
      @case ('aerial') {
        <p i18n="@@map.aerialBy">
          Ortofoto de <a href="https://www.geo.euskadi.eus/" rel="noopener">geoEuskadi</a>, Eusko
          Jaurlaritza / Gobierno Vasco.
        </p>
      }
      @case ('satellite') {
        <p i18n="@@map.satelliteBy">
          Imagen de satélite Sentinel-2 del
          <a href="https://www.ign.es/" rel="noopener">Instituto Geográfico Nacional</a>, CC BY 4.0
          scne.es.
        </p>
      }
    }
    <p i18n="@@map.by">
      Mapa de <a href="https://openfreemap.org" rel="noopener">OpenFreeMap</a> ©
      <a href="https://www.openmaptiles.org/" rel="noopener">OpenMapTiles</a>, con datos de
      <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a>
    </p>
  `,
  styles: `
    /* Side by side where there is room for both, the map's own nearer the edge; one over the other
       on a phone. */
    :host {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      column-gap: 0.5em;
    }
    p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
      text-align: right;
    }
    a {
      color: inherit;
    }
  `,
})
export class MapCredits {
  /** The picture on the map under its marks, owed a credit: the aerial photo, the satellite's, none. */
  readonly picture = input<'aerial' | 'satellite' | null>(null);
}

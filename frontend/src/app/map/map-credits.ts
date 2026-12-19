import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Who the map is by, in a line under it. The OpenStreetMap Foundation's attribution guidelines
 * (1.5.2, interactive maps) ask for the credit in a corner of the map or adjacent to it. In a corner
 * it has to be seen as the map loads and may fold only after five seconds or a touch, which had a box
 * open over every map and shut again; a credit only on an "about" page is not allowed for a map.
 * Under the map it is always in sight and never in the way. OpenFreeMap asks for these three names,
 * each a link.
 */
@Component({
  selector: 'bd-map-credits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p i18n="@@map.by">
      Mapa de <a href="https://openfreemap.org" rel="noopener">OpenFreeMap</a> ©
      <a href="https://www.openmaptiles.org/" rel="noopener">OpenMapTiles</a>, con datos de
      <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a>
    </p>
  `,
  styles: `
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
export class MapCredits {}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { WeatherWarning } from '../../api/models';
import { WeatherWarningList } from '../../shared/weather-warning-list';

/** Euskalmet's warnings for snow, frost, rain and wind, today and the two days after: none most days. */
@Component({
  selector: 'bd-weather-panel',
  imports: [WeatherWarningList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-labelledby': 'weather-title' },
  template: `
    <h3 id="weather-title" i18n="@@weather.title">Avisos meteorológicos</h3>
    <bd-weather-warning-list [warnings]="warnings()" [compact]="true" />
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      margin-bottom: 1.25rem;
    }
    h3 {
      margin: 0;
      font: var(--mat-sys-title-medium);
    }
  `,
})
export class WeatherPanel {
  readonly warnings = input.required<WeatherWarning[]>();
}

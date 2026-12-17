import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Road } from '../api/models';
import { currentLang, pagePath } from '../core/locale';
import { RoadMatch, matchRoads, roadEnds } from '../core/road-finder';
import { parseRoadCode, roadSlug } from '../core/road-code';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/** Suggestions shown at once: enough to choose from without scrolling the list on a phone. */
const MAX_MATCHES = 12;
const BUSIEST = 8;

/**
 * Finds a road by code, in any spelling ("ap68", "n 1", "N-I"), or by a town it runs through
 * ("mungia", "donosti"). Each suggestion names the towns at the road's ends.
 */
@Component({
  selector: 'bd-road-search',
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, Icon, RoadBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (submit)="submit($event)" role="search">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label i18n="@@search.label">¿Por qué carretera vas?</mat-label>
        <bd-icon matPrefix name="search" class="prefix" />
        <input
          matInput
          type="search"
          autocomplete="off"
          spellcheck="false"
          [value]="query()"
          (input)="type($any($event.target).value)"
          [matAutocomplete]="auto"
          i18n-placeholder="@@search.placeholder"
          placeholder="AP-8, BI-631 o una localidad"
        />
        <mat-autocomplete
          #auto="matAutocomplete"
          (optionSelected)="select($event)"
          [hideSingleSelectionIndicator]="true"
        >
          @for (match of matches(); track match.road.code) {
            <mat-option [value]="match.road.code">
              <span class="option">
                <bd-road-badge [code]="match.road.code" />
                <span class="text">
                  @if (ends(match.road); as ends) {
                    <span class="ends">{{ ends }}</span>
                  }
                  <span class="meta">
                    @if (match.town) {
                      <span class="town">
                        <bd-icon name="location-on" />
                        <span class="visually-hidden" i18n="@@search.through">pasa por</span>
                        {{ match.town }}
                      </span>
                    }
                    @if (match.road.activeIncidents === 0) {
                      <ng-container i18n="@@search.none">sin incidencias</ng-container>
                    } @else {
                      <ng-container i18n="@@search.count">{match.road.activeIncidents, plural,
                        =1 {1 incidencia}
                        other {{{match.road.activeIncidents}} incidencias}
                      }</ng-container>
                    }
                  </span>
                </span>
              </span>
            </mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    </form>
    @if (notFound()) {
      <p class="hint" role="status" i18n="@@search.invalid">
        Escribe un código de carretera, como AP-8 o GI-20, o el nombre de una localidad.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
    .prefix {
      margin: 0 0.25rem 0 0.75rem;
      color: var(--mat-sys-on-surface-variant);
    }
    .option {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.35rem 0;
    }
    .text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .ends {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 0.6rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .town {
      display: inline-flex;
      align-items: center;
      gap: 0.15rem;
      color: var(--mat-sys-on-surface);
    }
    .hint {
      margin: 0.5rem 0 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class RoadSearch {
  readonly roads = input<Road[]>([]);

  private readonly router = inject(Router);
  private readonly lang = currentLang();
  private readonly trigger = viewChild.required(MatAutocompleteTrigger);

  protected readonly query = signal('');
  protected readonly notFound = signal(false);

  /** What was typed matches; before anything is typed, the roads with most incidents now. */
  protected readonly matches = computed<RoadMatch[]>(() => {
    if (this.query().trim() === '') {
      return [...this.roads()]
        .sort((a, b) => b.activeIncidents - a.activeIncidents)
        .slice(0, BUSIEST)
        .map((road) => ({ road, town: null }));
    }
    return matchRoads(this.roads(), this.query()).slice(0, MAX_MATCHES);
  });

  protected readonly ends = roadEnds;

  protected type(value: string): void {
    this.query.set(value);
    this.notFound.set(false);
  }

  protected select(event: MatAutocompleteSelectedEvent): void {
    this.go(event.option.value as string);
  }

  /**
   * Enter opens the road typed, or the first whose code starts with it. A town is not a road: with
   * several roads through it, the suggestions stay open to choose one.
   */
  protected submit(event: Event): void {
    event.preventDefault();
    const matches = matchRoads(this.roads(), this.query());
    const first = matches[0];
    const code =
      parseRoadCode(this.query()) ??
      (first && (first.town === null || matches.length === 1) ? first.road.code : null);
    if (code) {
      this.go(code);
    } else if (matches.length > 0) {
      this.trigger().openPanel();
    } else {
      this.notFound.set(true);
    }
  }

  private go(code: string): void {
    this.notFound.set(false);
    this.query.set('');
    void this.router.navigateByUrl('/' + pagePath('road', this.lang, roadSlug(code)));
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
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
import { Road, TownSummary } from '../api/models';
import { currentLang, pagePath } from '../core/locale';
import { RoadMatch, matchRoads, roadEnds } from '../core/road-finder';
import { parseRoadCode, roadQuery, roadSlug } from '../core/road-code';
import { provinceName } from '../core/provinces';
import { TownMatch, matchTowns, townSlug } from '../core/towns';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/** Suggestions shown at once: enough to choose from without scrolling the list on a phone. */
const MAX_MATCHES = 12;
const BUSIEST = 8;

/** Towns suggested above the roads: the one meant is among the first, and the roads are what most look for. */
const MAX_TOWNS = 3;

/** What a town's suggestion carries as its value, before its slug: a road's is its code. */
const TOWN = 'town:';

/**
 * Finds a road by code, in any spelling ("ap68", "n 1", "N-I"), or by a town it runs through
 * ("mungia", "donosti"), and the town itself, which has a page of its own. Each road's suggestion
 * names the towns at its ends.
 */
@Component({
  selector: 'bd-road-search',
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, Icon, RoadBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (submit)="submit($event)" role="search">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label i18n="@@search.label">Busca una carretera o una localidad</mat-label>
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
          placeholder="AP-8, BI-631, Durango…"
        />
        <mat-autocomplete
          #auto="matAutocomplete"
          (optionSelected)="select($event)"
          [hideSingleSelectionIndicator]="true"
        >
          @for (match of townMatches(); track match.town.slug) {
            <mat-option [value]="townValue(match)">
              <span class="option">
                <span class="place"><bd-icon name="location-on" /></span>
                <!-- The spaces are kept (&ngsp;) so that the option is read out word by word. -->
                <span class="text">
                  <span class="ends">{{ match.town.name }}</span>&ngsp;
                  <span class="meta">
                    <span i18n="@@search.town">Localidad</span>&ngsp;
                    <span>{{ province(match) }}</span>
                    @if (match.by) {
                      &ngsp;<span class="town">
                        <span class="visually-hidden" i18n="@@search.alsoCalled"
                          >también llamada</span
                        >
                        {{ match.by }}
                      </span>
                    }
                  </span>
                </span>
              </span>
            </mat-option>
          }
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
    // As wide as a road's badge, so that names line up down the list.
    .place {
      display: inline-flex;
      justify-content: center;
      flex: none;
      width: 3.25rem;
      color: var(--mat-sys-primary);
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
  /** Every town, to offer the page of the one typed; none while they are not in yet. */
  readonly towns = input<TownSummary[]>([]);
  /**
   * The towns are on their way, as in a page's first moments: Enter pressed then waits for them
   * rather than answer without them, with the roads through a town or with "not found".
   */
  readonly townsPending = input(false);

  private readonly router = inject(Router);
  private readonly lang = currentLang();
  private readonly trigger = viewChild.required(MatAutocompleteTrigger);

  protected readonly query = signal('');
  protected readonly notFound = signal(false);
  /** What Enter was pressed on before the towns were in, to answer once they are. */
  private readonly awaited = signal<string | null>(null);

  constructor() {
    effect(() => {
      const typed = this.awaited();
      if (typed === null || this.townsPending()) {
        return;
      }
      untracked(() => {
        this.awaited.set(null);
        // Typed on since: that Enter no longer stands.
        if (this.query() === typed) {
          this.answer(typed);
        }
      });
    });
  }

  /** What was typed matches; before anything is typed, the roads with most incidents now. */
  protected readonly matches = computed<RoadMatch[]>(() => {
    if (this.query().trim() === '') {
      return [...this.roads()]
        .sort((a, b) => b.activeIncidents - a.activeIncidents)
        .slice(0, BUSIEST)
        .map((road) => ({ road, town: null }));
    }
    return matchRoads(this.roads(), this.query()).slice(0, MAX_MATCHES - this.townMatches().length);
  });

  /** The towns what was typed may mean, the likeliest first. */
  protected readonly townMatches = computed<TownMatch[]>(() =>
    matchTowns(this.towns(), this.query()).slice(0, MAX_TOWNS),
  );

  protected readonly ends = roadEnds;

  protected type(value: string): void {
    this.query.set(value);
    this.notFound.set(false);
    this.awaited.set(null);
  }

  protected townValue(match: TownMatch): string {
    return TOWN + match.town.slug;
  }

  protected province(match: TownMatch): string {
    return provinceName(match.town.province);
  }

  protected select(event: MatAutocompleteSelectedEvent): void {
    const value = event.option.value as string;
    if (value.startsWith(TOWN)) {
      this.goToTown(value.slice(TOWN.length));
    } else {
      this.go(value);
    }
  }

  /**
   * Enter opens the road typed, or the first whose code starts with it. Otherwise the town typed, when
   * it can only be one: the only match, or one that goes by exactly that name. With several to choose
   * from, towns or the roads through a village, the suggestions stay open.
   */
  protected submit(event: Event): void {
    event.preventDefault();
    this.answer(this.query());
  }

  private answer(typed: string): void {
    const roads = matchRoads(this.roads(), typed);
    const prefix = roadQuery(typed);
    const byCode = roads.find((match) => prefix !== '' && match.road.code.startsWith(prefix));
    const code = parseRoadCode(typed) ?? byCode?.road.code ?? null;
    if (code) {
      this.go(code);
      return;
    }
    if (this.townsPending()) {
      this.awaited.set(typed);
      return;
    }
    const towns = matchTowns(this.towns(), typed);
    const slug = townSlug(typed);
    const town =
      towns.find((match) => match.town.slug === slug || match.town.aliases.includes(slug)) ??
      (towns.length === 1 ? towns[0] : null);
    if (town) {
      this.goToTown(town.town.slug);
    } else if (towns.length === 0 && roads.length === 1) {
      this.go(roads[0].road.code);
    } else if (roads.length > 0 || towns.length > 0) {
      this.openSuggestions();
    } else {
      this.notFound.set(true);
    }
  }

  /**
   * Enter pressed while the page is still starting reaches the form before the list of suggestions is
   * there to open: nothing to do then, and typing or Enter again a moment later shows it.
   */
  private openSuggestions(): void {
    const trigger = this.trigger();
    if (trigger.autocomplete) {
      trigger.openPanel();
    }
  }

  private go(code: string): void {
    this.leave('/' + pagePath('road', this.lang, roadSlug(code)));
  }

  private goToTown(slug: string): void {
    this.leave('/' + pagePath('town', this.lang, slug));
  }

  private leave(path: string): void {
    this.notFound.set(false);
    this.query.set('');
    void this.router.navigateByUrl(path);
  }
}

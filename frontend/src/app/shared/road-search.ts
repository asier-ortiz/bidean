import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Road } from '../api/models';
import { currentLang, pagePath } from '../core/locale';
import { parseRoadCode, roadQuery, roadSlug } from '../core/road-code';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/** Finds a road by code, in any spelling: "ap68", "n 1", "N-I". */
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
          autocapitalize="characters"
          spellcheck="false"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
          [matAutocomplete]="auto"
          i18n-placeholder="@@search.placeholder"
          placeholder="AP-8, N-1, BI-30…"
        />
        <mat-autocomplete
          #auto="matAutocomplete"
          (optionSelected)="select($event)"
          [hideSingleSelectionIndicator]="true"
        >
          @for (road of matches(); track road.code) {
            <mat-option [value]="road.code">
              <span class="option">
                <bd-road-badge [code]="road.code" />
                <span class="count">
                  @if (road.activeIncidents === 0) {
                    <ng-container i18n="@@search.none">sin incidencias</ng-container>
                  } @else {
                    <ng-container i18n="@@search.count">{road.activeIncidents, plural,
                      =1 {1 incidencia}
                      other {{{road.activeIncidents}} incidencias}
                    }</ng-container>
                  }
                </span>
              </span>
            </mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    </form>
    @if (notFound()) {
      <p class="hint" role="status" i18n="@@search.invalid">
        Escribe un código de carretera, como AP-8 o GI-20.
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
    }
    .count {
      color: var(--mat-sys-on-surface-variant);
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

  protected readonly query = signal('');
  protected readonly notFound = signal(false);

  /** Roads whose code starts with what has been typed; busiest first when nothing is typed. */
  protected readonly matches = computed(() => {
    const typed = roadQuery(this.query());
    const roads = this.roads();
    if (typed.length === 0) {
      return [...roads].sort((a, b) => b.activeIncidents - a.activeIncidents).slice(0, 8);
    }
    const exact = parseRoadCode(this.query());
    return roads.filter((road) => road.code.startsWith(typed) || road.code === exact).slice(0, 12);
  });

  protected select(event: MatAutocompleteSelectedEvent): void {
    this.go(event.option.value as string);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const code = parseRoadCode(this.query()) ?? this.matches()[0]?.code ?? null;
    if (code) {
      this.go(code);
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

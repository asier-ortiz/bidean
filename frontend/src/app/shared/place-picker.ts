import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { Api } from '../api/api';
import { places } from '../api/fn/places/places';
import { Place } from '../api/models';
import { placeFoundBy, placeSort, placeWhere } from '../core/trips';
import { Icon } from './icon';

/** Fewer letters than this are not searched: the API finds nothing for them either. */
const FEWEST_LETTERS = 2;

/** After the last key: a name typed at once is one search, not one a letter. */
const SETTLES_AFTER_MS = 200;

interface Found {
  /** What was searched. */
  typed: string;
  places: Place[];
  failed: boolean;
}

/**
 * Chooses a place by typing some of its name: a city, a town, a village or a hamlet, a district of
 * one, or an airport, a hospital, a campus or an industrial estate, each told apart from the others
 * of its name by its municipality and its province. The
 * places are searched on the server as they are typed, since there are thousands of them, and by
 * every name they have: one found by another name than the one it goes by is shown with it. A place
 * is chosen from the list, and typing on after that un-chooses it.
 */
@Component({
  selector: 'bd-place-picker',
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <bd-icon matPrefix name="location-on" class="prefix" />
      <input
        matInput
        type="search"
        autocomplete="off"
        spellcheck="false"
        [value]="text()"
        (input)="type($any($event.target).value)"
        [matAutocomplete]="auto"
      />
      <mat-autocomplete
        #auto="matAutocomplete"
        class="bd-place-options"
        autoActiveFirstOption
        [displayWith]="nameOf"
        (optionSelected)="choose($event)"
        [hideSingleSelectionIndicator]="true"
      >
        @for (found of suggestions(); track found.slug) {
          <mat-option [value]="found">
            <!-- The space is kept (&ngsp;) so that the option is read out as two things. -->
            <span class="option">
              <span class="name">{{ found.name }}</span>&ngsp;
              <span class="where">
                <!-- Found by another of its names: that one first, since it is what was typed. Or
                     else what it is, where it is no place people live in. -->
                @if (said(found); as said) {
                  <span class="also">
                    @if (said.another) {
                      <span class="visually-hidden" i18n="@@place.alsoCalled">también llamado</span>
                    }
                    {{ said.text }}</span
                  >&ngsp;
                  @if (where(found)) {
                    <span aria-hidden="true">·</span>&ngsp;
                  }
                }
                {{ where(found) }}
              </span>
            </span>
          </mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
    @if (failed()) {
      <p class="hint" role="status" i18n="@@place.failed">
        Ahora mismo no se pueden buscar lugares. Prueba dentro de un momento.
      </p>
    } @else if (none()) {
      <p class="hint" role="status" i18n="@@place.none">
        No hay ningún lugar que empiece así. Prueba con el nombre de un pueblo, de un barrio o de
        una ciudad.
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
      flex-direction: column;
      min-width: 0;
      padding: 0.35rem 0;
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    // On as many lines as it takes: it is what tells a place from its namesakes, and the other name
    // of a hospital can be longer than a phone is wide.
    .where {
      overflow-wrap: anywhere;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .also {
      color: var(--mat-sys-on-surface);
    }
    .hint {
      margin: 0.5rem 0 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PlacePicker {
  /** What the place is for: "Desde", "Hasta". */
  readonly label = input.required<string>();
  /** The place chosen, which the box shows by its name; null for none. */
  readonly place = input<Place | null>(null);
  /** A place chosen from the list; null when what is typed after that is no longer it. */
  readonly picked = output<Place | null>();

  private readonly api = inject(Api);

  /** What the box shows: the chosen place's name, until something else is typed. */
  protected readonly text = linkedSignal(() => this.place()?.name ?? '');
  /** What is searched: nothing while the box shows the chosen place. */
  private readonly typed = signal('');

  private readonly found = toSignal(
    toObservable(this.typed).pipe(
      debounceTime(SETTLES_AFTER_MS),
      distinctUntilChanged(),
      switchMap((typed) =>
        typed.length < FEWEST_LETTERS
          ? of<Found>({ typed, places: [], failed: false })
          : this.api.invoke(places, { q: typed }).pipe(
              map((list): Found => ({ typed, places: list, failed: false })),
              catchError(() => of<Found>({ typed, places: [], failed: true })),
            ),
      ),
    ),
    { initialValue: { typed: '', places: [], failed: false } as Found },
  );

  /** What the last search found, while it is still what is typed. */
  private readonly current = computed(() =>
    this.found().typed === this.typed() ? this.found() : null,
  );
  protected readonly suggestions = computed(() => this.current()?.places ?? []);
  protected readonly failed = computed(() => this.current()?.failed ?? false);
  protected readonly none = computed(() => {
    const current = this.current();
    return (
      current !== null && current.typed.length >= FEWEST_LETTERS && current.places.length === 0
    );
  });

  protected readonly where = placeWhere;
  /** The other name what is typed found a place by, to show it with the one it goes by. */
  protected readonly foundBy = (place: Place): string | null =>
    placeFoundBy(place, this.current()?.typed ?? '');
  /**
   * What is said of a place before where it is: the other name it was found by, which says what it
   * is as well (Hospital Universitario de Cruces), or else what it is when nobody lives in it.
   */
  protected readonly said = (place: Place): { text: string; another: boolean } | null => {
    const other = this.foundBy(place);
    if (other !== null) {
      return { text: other, another: true };
    }
    const sort = placeSort(place);
    return sort === null ? null : { text: sort, another: false };
  };
  /** What the box shows of the option chosen: its name, not what stands for it. */
  protected readonly nameOf = (place: Place | null): string => place?.name ?? '';

  protected type(value: string): void {
    this.text.set(value);
    this.typed.set(value.trim());
    if (this.place() !== null) {
      this.picked.emit(null);
    }
  }

  protected choose(event: MatAutocompleteSelectedEvent): void {
    const chosen = event.option.value as Place;
    this.text.set(chosen.name);
    this.typed.set('');
    this.picked.emit(chosen);
  }
}

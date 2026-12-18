import { Injectable, PLATFORM_ID, computed, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { towns } from '../api/fn/towns/towns';
import { TownSummary } from '../api/models';
import { fold, townWords } from './road-finder';

/** A town that matches what was typed. */
export interface TownMatch {
  town: TownSummary;
  /**
   * The other name it was found by, when the name it goes by does not show what was typed:
   * `Legutiano` for Legutio. Null when its own name matches.
   */
  by: string | null;
}

/**
 * A name as the API writes a town's slug: lower case, without accents, hyphens for everything else.
 * `Donostia/San Sebastián` is `donostia-san-sebastian`, and so is the feeds' `Donostia-San Sebastián`.
 */
export function townSlug(name: string): string {
  return fold(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Towns with a word that starts with what was typed in the name they go by, and then those with
 * another name, one they have or had, that starts with it; the largest first within each. Another
 * name counts from its start only: some are long official titles, with words half the map shares.
 * Case and accents do not count. Fewer than two letters match nothing.
 */
export function matchTowns(all: readonly TownSummary[], typed: string): TownMatch[] {
  const words = townWords(typed);
  if (!words) {
    return [];
  }
  const start = fold(typed).trim().replace(/\s+/g, ' ');
  const matches: TownMatch[] = [];
  for (const town of all) {
    if (words.test(fold(town.name))) {
      matches.push({ town, by: null });
    } else {
      const other = town.otherNames.find((name) => fold(name).startsWith(start));
      if (other) {
        matches.push({ town, by: other });
      }
    }
  }
  return matches.sort(
    (a, b) =>
      Number(a.by !== null) - Number(b.by !== null) ||
      (b.town.population ?? 0) - (a.town.population ?? 0),
  );
}

/** A province's name in the language of the page. */
export function provinceName(province: TownSummary['province']): string {
  switch (province) {
    case 'ARABA':
      return $localize`:@@province.araba:Álava`;
    case 'BIZKAIA':
      return $localize`:@@province.bizkaia:Bizkaia`;
    case 'GIPUZKOA':
      return $localize`:@@province.gipuzkoa:Gipuzkoa`;
  }
}

/**
 * Every town, for the search to offer the page of the one typed; fetched once, and in the browser
 * only: nobody types into a page the server is rendering, and the list would weigh on every page it
 * came with. They change with a monthly import: nothing here reloads them.
 */
@Injectable({ providedIn: 'root' })
export class TownDirectory {
  private readonly api = inject(Api);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly resource = rxResource({
    params: () => (this.browser ? true : undefined),
    stream: () => this.api.invoke(towns),
  });

  readonly list = computed<TownSummary[]>(() =>
    this.resource.hasValue() ? this.resource.value() : [],
  );

  /**
   * On their way: asked for and not in yet, as in the first moments of a page. A search made then has
   * not been told the towns, which is not the same as there being none by that name.
   */
  readonly pending = computed(() => this.resource.isLoading() && !this.resource.hasValue());
}

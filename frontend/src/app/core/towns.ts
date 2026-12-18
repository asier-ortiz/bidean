import { Injectable, computed, inject } from '@angular/core';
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

/** Every town by its slug and by the shorter ones it answers to. */
export function townIndex(all: readonly TownSummary[]): Map<string, TownSummary> {
  const index = new Map<string, TownSummary>();
  for (const town of all) {
    index.set(town.slug, town);
    for (const alias of town.aliases) {
      index.set(alias, town);
    }
  }
  return index;
}

/**
 * The town a name means, however it is spelt: as the API tells it for the incidents. By the whole
 * name; for a bilingual one, by either of its two names as long as the other is not another town's;
 * for names joined by a hyphen, by both, which must be the same town's. Null for a place that is not
 * a municipality (a village of one) or that two could be.
 */
export function townNamed(index: Map<string, TownSummary>, name: string): TownSummary | null {
  const whole = index.get(townSlug(name));
  if (whole) {
    return whole;
  }
  if (name.includes('/')) {
    const found = new Set(
      name
        .split('/')
        .map((part) => index.get(townSlug(part)))
        .filter((town) => town !== undefined),
    );
    return found.size === 1 ? [...found][0] : null;
  }
  const halves = name.split('-').map((part) => index.get(townSlug(part)));
  const one =
    halves.length > 1 && halves.every((town) => town !== undefined) && new Set(halves).size === 1;
  return one ? (halves[0] ?? null) : null;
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
 * Every town, shared by what searches them and what links to their pages, so it is fetched once.
 * They change with a monthly import: nothing here reloads them.
 */
@Injectable({ providedIn: 'root' })
export class TownDirectory {
  private readonly api = inject(Api);

  private readonly resource = rxResource({ stream: () => this.api.invoke(towns) });

  readonly loaded = computed(() => this.resource.hasValue());
  readonly list = computed<TownSummary[]>(() =>
    this.resource.hasValue() ? this.resource.value() : [],
  );
  private readonly index = computed(() => townIndex(this.list()));

  /** The town a name means; null while the towns are not in yet, or when it means none. */
  named(name: string): TownSummary | null {
    return townNamed(this.index(), name);
  }
}

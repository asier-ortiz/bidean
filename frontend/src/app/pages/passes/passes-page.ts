import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Api } from '../../api/api';
import { passes } from '../../api/fn/mountain-passes/passes';
import { MountainPass } from '../../api/models';
import { basqueList } from '../../core/basque';
import { Formats } from '../../core/format';
import { reloadOnLiveRevision } from '../../core/live';
import { currentLang } from '../../core/locale';
import { pageMemory } from '../../core/page-memory';
import { matchesPass, passName, restricted } from '../../core/passes';
import { Seo } from '../../core/seo';
import { WeatherWarnings } from '../../core/weather';
import { provinceName } from '../../core/provinces';
import { LiveMap } from '../../map/live-map';
import { Icon } from '../../shared/icon';
import { PassList } from '../../shared/pass-list';
import { WeatherWarningList } from '../../shared/weather-warning-list';

type Province = NonNullable<MountainPass['province']>;

interface Group {
  id: Province | 'other';
  name: string;
  passes: MountainPass[];
}

const PROVINCES: readonly Province[] = ['ARABA', 'BIZKAIA', 'GIPUZKOA'];

/**
 * Every mountain pass of the Basque Country and what it allows, as the Traffic Directorate's latest
 * bulletin says: those that ask for caution or chains, or are closed, first, then all of them by
 * province, each under its own name, and on a map. Out of season there is no bulletin, and the page
 * says so.
 */
@Component({
  selector: 'bd-passes-page',
  imports: [Icon, LiveMap, MatFormFieldModule, MatInputModule, PassList, WeatherWarningList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './passes-page.html',
  styleUrl: './passes-page.scss',
})
export class PassesPage {
  private readonly api = inject(Api);
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);
  protected readonly weather = inject(WeatherWarnings);

  private readonly bulletin = rxResource({ stream: () => this.api.invoke(passes) });

  protected readonly loaded = computed(() => this.bulletin.hasValue());
  protected readonly failed = computed(() => !!this.bulletin.error());
  /** Still to come: shapes keep the room of the page's parts meanwhile. */
  protected readonly pending = computed(() => !this.loaded() && !this.failed());
  protected readonly all = computed<MountainPass[]>(() =>
    this.bulletin.hasValue() ? this.bulletin.value() : [],
  );
  /** Those that ask something of a driver, the most restrictive first, as the API gives them. */
  protected readonly restricted = computed(() => this.all().filter(restricted));
  /** When the latest word on any pass is from: the bulletin, or an update of a pass since. */
  protected readonly reportedAt = computed(() =>
    this.all()
      .map((pass) => pass.reportedAt)
      .reduce<string | null>((latest, at) => (latest === null || at > latest ? at : latest), null),
  );
  /**
   * The passes that ask something of drivers and that nothing places, by name: among those listed
   * first and missing from the map, which is said under it. An open pass the map lacks is not worth a
   * line to whoever came to see which ones are not.
   */
  protected readonly unplaced = computed(() => {
    const names = this.restricted()
      .filter((pass) => pass.longitude === null || pass.latitude === null)
      .map(passName);
    return { count: names.length, names: this.list(names) };
  });

  /** The name being looked for, which Back brings back with the list as short as it left it. */
  private readonly memory = pageMemory<{ query: string }>('bideanPasses');
  protected readonly query = signal(this.memory.saved?.query ?? '');

  /** By province, each in the order of its names, so that a pass is found by reading down. */
  protected readonly groups = computed<Group[]>(() => {
    const wanted = this.all()
      .filter((pass) => matchesPass(pass, this.query()))
      .sort((a, b) => passName(a).localeCompare(passName(b), this.lang));
    return [
      ...PROVINCES.map((province) => ({
        id: province,
        name: provinceName(province),
        passes: wanted.filter((pass) => pass.province === province),
      })),
      {
        id: 'other' as const,
        name: $localize`:@@passes.otherProvince:Otros`,
        passes: wanted.filter((pass) => pass.province === null),
      },
    ].filter((group) => group.passes.length > 0);
  });

  constructor() {
    this.memory.keep(() => ({ query: this.query() }));
    // As on the other pages that show passes: read again when the live stream says things changed,
    // or that the page may have missed something.
    reloadOnLiveRevision(() => this.bulletin.reload());
    inject(Seo).update({
      title: $localize`:@@passes.title:Puertos de montaña de Euskadi hoy: abiertos, con cadenas o cerrados`,
      description: $localize`:@@passes.description:Cómo están ahora los puertos de montaña de Álava, Bizkaia y Gipuzkoa según el último boletín de la Dirección de Tráfico: Urkiola, Altube, Barazar, Etzegarate, Orduña y los demás, uno por uno y en el mapa.`,
      page: 'passes',
    });
  }

  private list(names: string[]): string {
    return this.lang === 'eu'
      ? basqueList(names)
      : new Intl.ListFormat(this.lang, { type: 'conjunction' }).format(names);
  }
}

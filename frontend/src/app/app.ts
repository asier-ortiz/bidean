import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { LANGS, LANG_NAMES, Lang, Page, currentLang, localizedPath, pagePath } from './core/locale';
import { LiveUpdates } from './core/live';
import { TrafficFreshness } from './core/traffic-freshness';
import { Theme } from './core/theme';
import { Freshness } from './shared/freshness';
import { SourceWarning } from './shared/source-warning';
import { Icon } from './shared/icon';
import { LiveNotices } from './shared/live-notices';

/** Application shell: header with language and theme, the routed page, and the footer. */
@Component({
  selector: 'bd-root',
  imports: [Freshness, Icon, LiveNotices, RouterLink, RouterOutlet, SourceWarning],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly theme = inject(Theme);
  protected readonly live = inject(LiveUpdates);
  private readonly freshness = inject(TrafficFreshness);

  protected readonly lang = currentLang();
  protected readonly langs = LANGS;
  protected readonly langNames = LANG_NAMES;
  protected readonly aboutPath = '/' + pagePath('about', this.lang);
  protected readonly dataPath = '/' + pagePath('data', this.lang);

  /** The page being shown and its parameter, to link to the same page in another language. */
  private readonly current = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => {
        let route = this.route.snapshot;
        while (route.firstChild) {
          route = route.firstChild;
        }
        return {
          page: (route.data['page'] as Page | undefined) ?? 'home',
          // A road's code or a town's slug: both are the same in every language.
          param: route.paramMap.get('code') ?? route.paramMap.get('slug') ?? undefined,
        };
      }),
    ),
    { initialValue: { page: 'home' as Page, param: undefined } },
  );

  /** The button says what it does: the theme it switches to, with that theme's icon. */
  protected readonly themeLabel = computed(() =>
    this.theme.dark()
      ? $localize`:@@theme.toLight:Usar el tema claro`
      : $localize`:@@theme.toDark:Usar el tema oscuro`,
  );

  protected readonly themeIcon = computed(() =>
    this.theme.dark() ? ('light-mode' as const) : ('dark-mode' as const),
  );

  /**
   * The badge's state: connected to Bidean is not live while the official source publishes nothing
   * new. Then it is grey and still, as the warning under the header says why.
   */
  protected readonly liveState = computed(() => {
    const status = this.live.status();
    return status === 'live' && this.freshness.traffic()?.stale ? 'stale' : status;
  });

  protected readonly liveLabel = computed(() => {
    switch (this.liveState()) {
      case 'live':
        return $localize`:@@live.on:En directo`;
      case 'stale':
        return $localize`:@@live.stale:Sin datos nuevos de la fuente oficial`;
      default:
        return $localize`:@@live.off:Sin conexión`;
    }
  });

  /** The same page in another language, keeping its query (the data page's filters, for one). */
  protected alternate(lang: Lang): string {
    const { page, param } = this.current();
    const query = this.router.url.split('?')[1];
    return localizedPath(page, lang, param) + (query ? `?${query}` : '');
  }
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { MatMenuModule } from '@angular/material/menu';
import { filter, map } from 'rxjs';
import { LANGS, LANG_NAMES, Lang, Page, currentLang, localizedPath, pagePath } from './core/locale';
import { Theme } from './core/theme';
import { Freshness } from './shared/freshness';
import { Icon } from './shared/icon';

/** Application shell: header with language and theme, the routed page, and the footer. */
@Component({
  selector: 'bd-root',
  imports: [Freshness, Icon, MatMenuModule, RouterLink, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly theme = inject(Theme);

  protected readonly lang = currentLang();
  protected readonly langs = LANGS;
  protected readonly langNames = LANG_NAMES;
  protected readonly aboutPath = '/' + pagePath('about', this.lang);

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
          param: route.paramMap.get('code') ?? undefined,
        };
      }),
    ),
    { initialValue: { page: 'home' as Page, param: undefined } },
  );

  protected readonly themeLabel = computed(() => {
    switch (this.theme.choice()) {
      case 'light':
        return $localize`:@@theme.light:Tema claro`;
      case 'dark':
        return $localize`:@@theme.dark:Tema oscuro`;
      default:
        return $localize`:@@theme.system:Tema del sistema`;
    }
  });

  protected readonly themeIcon = computed(() => {
    switch (this.theme.choice()) {
      case 'light':
        return 'light-mode' as const;
      case 'dark':
        return 'dark-mode' as const;
      default:
        return 'contrast' as const;
    }
  });

  protected alternate(lang: Lang): string {
    const { page, param } = this.current();
    return localizedPath(page, lang, param);
  }
}

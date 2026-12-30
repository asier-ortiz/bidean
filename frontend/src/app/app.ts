import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, fromEvent, map } from 'rxjs';
import { AlertSettings } from './core/alert-settings';
import { LANGS, LANG_NAMES, Lang, Page, currentLang, localizedPath, pagePath } from './core/locale';
import { LiveUpdates } from './core/live';
import { holdScrollOnReturn } from './core/scroll-return';
import { TrafficFreshness } from './core/traffic-freshness';
import { Theme } from './core/theme';
import { AlertDialog } from './shared/alert-dialog';
import { Freshness } from './shared/freshness';
import { SourceWarning } from './shared/source-warning';
import { ToTop } from './shared/to-top';
import { Icon } from './shared/icon';
import { LiveNotices } from './shared/live-notices';

/** Application shell: header with language and theme, the routed page, and the footer. */
@Component({
  selector: 'bd-root',
  imports: [
    AlertDialog,
    Freshness,
    Icon,
    LiveNotices,
    RouterLink,
    RouterOutlet,
    SourceWarning,
    ToTop,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  protected readonly theme = inject(Theme);
  protected readonly live = inject(LiveUpdates);
  private readonly freshness = inject(TrafficFreshness);
  protected readonly alertSettings = inject(AlertSettings);

  protected readonly lang = currentLang();
  protected readonly langs = LANGS;
  protected readonly langNames = LANG_NAMES;
  protected readonly aboutPath = '/' + pagePath('about', this.lang);
  protected readonly accessibilityPath = '/' + pagePath('accessibility', this.lang);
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

  /**
   * Where the skip link leads: this page's content. Written in full, since a bare "#main" is read
   * against the language's base address and led to the home page from every other one.
   */
  protected readonly skipHref = computed(() => {
    // The address is the router's, which no signal tells of: it changes when the page shown does.
    this.current();
    return this.location.prepareExternalUrl(this.router.url.split('#')[0]) + '#main';
  });

  constructor() {
    holdScrollOnReturn();

    // A page reached from another without the browser loading anything leaves the keyboard, and a
    // screen reader with it, where the link was, or nowhere if the link has gone: it is sent to the
    // new page's heading, which a screen reader then reads. Not on arrival, when the browser starts
    // at the top by itself, nor when only the query or the place within the page changes (a filter,
    // an incident shown in place).
    let shown: string | null = null;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const path = event.urlAfterRedirects.split(/[?#]/)[0];
        if (shown !== null && path !== shown) {
          afterNextRender(() => this.focusPage(), { injector: this.injector });
        }
        shown = path;
      });

    // Who gets about with the Tab key is shown where that heading is, as every stop of theirs is; a
    // finger or a mouse has no use for a ring around a heading. The browser cannot be left to tell
    // them apart: it draws the ring wherever a script takes the focus from something that showed it,
    // and the search box always does. On a phone, a road picked from the search with the keyboard's
    // Enter left its heading ringed, and the heading of the page gone to next with it. So the page
    // says which it is, from the Tab key until the next finger or mouse, and the styles go by that.
    const page = this.document.documentElement;
    fromEvent<KeyboardEvent>(this.document, 'keydown', { capture: true, passive: true })
      .pipe(
        filter((event) => event.key === 'Tab'),
        takeUntilDestroyed(),
      )
      .subscribe(() => page.toggleAttribute('data-keyboard', true));
    fromEvent(this.document, 'pointerdown', { capture: true, passive: true })
      .pipe(takeUntilDestroyed())
      .subscribe(() => page.removeAttribute('data-keyboard'));
  }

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

  /** The skip link takes the keyboard to the content, and leaves the address as it was. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  /** The page has been sent back to its top: the keyboard goes on from its heading, not its foot. */
  protected toTop(): void {
    this.focusPage();
  }

  /**
   * Sends the keyboard to the heading of the page just shown. A heading that waits for the page's
   * data (a town's name) is not there yet: the content takes the focus meanwhile, and hands it on as
   * the heading comes, unless the visitor has moved on by then. The page itself stays where the
   * router has put it: at its top, or where it was left.
   */
  private focusPage(): void {
    this.awaitedHeading?.disconnect();
    const main = this.main().nativeElement;
    const toHeading = (): boolean => {
      const heading = main.querySelector<HTMLElement>('h1');
      heading?.setAttribute('tabindex', '-1');
      heading?.focus({ preventScroll: true });
      return heading !== null;
    };
    if (toHeading()) {
      return;
    }
    main.focus({ preventScroll: true });
    const waiting = new MutationObserver(() => {
      if (main.ownerDocument.activeElement !== main || toHeading()) {
        waiting.disconnect();
      }
    });
    waiting.observe(main, { childList: true, subtree: true });
    this.awaitedHeading = waiting;
  }

  private awaitedHeading?: MutationObserver;

  /** The same page in another language, keeping its query (the data page's filters, for one). */
  protected alternate(lang: Lang): string {
    const { page, param } = this.current();
    const query = this.router.url.split('?')[1];
    return localizedPath(page, lang, param) + (query ? `?${query}` : '');
  }
}

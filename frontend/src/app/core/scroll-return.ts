import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, DestroyRef, PLATFORM_ID, inject } from '@angular/core';
import { NavigationStart, Router, Scroll } from '@angular/router';

/** How long a page come back to is kept where it was left, while it fills. */
export const RETURN_HOLD_MS = 8_000;

/**
 * Back puts a page where it was left. The router does that (app.config.ts) as soon as the page is
 * drawn, which is too soon for a page that asks for its data again: it is a heading over a
 * "loading" then, the browser goes as far down as that lets it, and the list arrives under a visitor
 * left near its top. A page that is whole at once still grows above what is in sight a moment later
 * (a warning, a list that waited), and the browser moves the page by as much.
 *
 * So the page is put back where it was every time its length changes, until the visitor touches it
 * or goes elsewhere, or until what was asked for has had the time to come.
 *
 * To be called once, where the app starts.
 */
export function holdScrollOnReturn(): void {
  const document = inject(DOCUMENT);
  const view = document.defaultView;
  // On the server there is nothing to scroll; a browser that cannot tell when the page grows is
  // left as the router leaves it.
  if (
    !isPlatformBrowser(inject(PLATFORM_ID)) ||
    !view ||
    typeof view.ResizeObserver === 'undefined'
  ) {
    return;
  }
  let release: (() => void) | null = null;
  const events = inject(Router).events.subscribe((event) => {
    if (event instanceof NavigationStart || event instanceof Scroll) {
      release?.();
      // The router tells where it has put the page: where it was left, only for Back and Forward.
      release =
        event instanceof Scroll && event.position && event.scrollBehavior !== 'manual'
          ? hold(view, document, event.position)
          : null;
    }
  });
  inject(DestroyRef).onDestroy(() => {
    events.unsubscribe();
    release?.();
  });
}

/** What tells that the visitor has taken the page in hand: from then on it is theirs to move. */
const TOUCHES = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;

function hold(
  view: Window & typeof globalThis,
  document: Document,
  [left, top]: [number, number],
): () => void {
  const put = () => {
    // A page still too short stops short of it, and is tried again as it grows.
    if (Math.abs(view.scrollY - top) > 1 || Math.abs(view.scrollX - left) > 1) {
      view.scrollTo({ left, top, behavior: 'instant' });
    }
  };
  // The body is as long as the page; it tells of its length at once, and then as it changes.
  const lengths = new view.ResizeObserver(put);
  lengths.observe(document.body);
  const release = () => {
    lengths.disconnect();
    view.clearTimeout(timer);
    for (const touch of TOUCHES) {
      view.removeEventListener(touch, release, true);
    }
  };
  const timer = view.setTimeout(release, RETURN_HOLD_MS);
  for (const touch of TOUCHES) {
    view.addEventListener(touch, release, { capture: true, passive: true });
  }
  return release;
}

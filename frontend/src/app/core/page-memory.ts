import { PLATFORM_ID, effect, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';

export interface PageMemory<T> {
  /**
   * The page as it was left, only when coming back to it with Back or Forward: a link opens it as
   * new, and a reload as the server rendered it.
   */
  readonly saved: T | null;
  /** Keeps what `state` returns, again whenever the signals it reads change. */
  keep(state: () => T): void;
}

/**
 * What the visitor changed on a page (a search typed, a list unfolded), kept in the page's own entry
 * of the browser's history so that Back brings it back, scrolled to where it was. To be called while
 * the page's component is created.
 */
export function pageMemory<T>(key: string): PageMemory<T> {
  const browser = isPlatformBrowser(inject(PLATFORM_ID));
  const returning = inject(Router).currentNavigation()?.trigger === 'popstate';
  const entry =
    browser && returning ? (history.state as Record<string, T | undefined> | null) : null;
  return {
    saved: entry?.[key] ?? null,
    keep(state) {
      if (!browser) {
        return;
      }
      effect(() => {
        const value = state();
        try {
          history.replaceState({ ...history.state, [key]: value }, '');
        } catch {
          // Safari refuses after 100 calls in 30 seconds; the page still works, Back forgets.
        }
      });
    },
  };
}

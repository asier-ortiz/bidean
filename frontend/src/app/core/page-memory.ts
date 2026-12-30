import { PLATFORM_ID, effect, inject, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';

export interface PageMemory<T> {
  /**
   * The page as it was left, only when it has been come back to with Back or Forward: a link opens
   * it as new, and a reload as the server rendered it. Read whenever the page starts over: as it is
   * created, and as it goes on to show something else (another town, on the page of towns).
   */
  readonly saved: T | null;
  /** Keeps what `state` returns, again whenever the signals it reads change. */
  keep(state: () => T): void;
}

/**
 * Whether what the page shows was come back to with Back or Forward, and not opened by a link or
 * loaded by the browser. Never a reason by itself for whatever reads it to be worked out again.
 */
export function cameBack(router: Router): boolean {
  return untracked(
    () => (router.currentNavigation() ?? router.lastSuccessfulNavigation())?.trigger === 'popstate',
  );
}

/**
 * What the visitor changed on a page (a search typed, a list unfolded), kept in the page's own entry
 * of the browser's history so that Back brings it back, as long as it was: the page is then put
 * where it was left (scroll-return.ts), which is the same place only on a page of the same shape.
 * To be called while the page's component is created.
 */
export function pageMemory<T>(key: string): PageMemory<T> {
  const browser = isPlatformBrowser(inject(PLATFORM_ID));
  const router = inject(Router);
  return {
    get saved() {
      const entry =
        browser && cameBack(router)
          ? (history.state as Record<string, T | undefined> | null)
          : null;
      return entry?.[key] ?? null;
    },
    keep(state) {
      if (!browser) {
        return;
      }
      effect(() => {
        const value = state();
        // An incident picked on a road's page is another entry of the history, with nothing in it
        // yet: what is kept goes into every entry the page comes to stand on.
        router.lastSuccessfulNavigation();
        try {
          history.replaceState({ ...history.state, [key]: value }, '');
        } catch {
          // Safari refuses after 100 calls in 30 seconds; the page still works, Back forgets.
        }
      });
    },
  };
}

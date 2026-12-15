import { DestroyRef, PLATFORM_ID, Signal, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Narrower than this, a chart wider than tall leaves its marks too small to read. */
const NARROW = '(max-width: 719px)';

/**
 * Whether the screen is as narrow as a phone's or a small tablet's held upright, kept up to date as it
 * turns. False on the server, which lays pages out for a wide screen. Call it in an injection context.
 */
export function narrowScreen(): Signal<boolean> {
  const query = isPlatformBrowser(inject(PLATFORM_ID))
    ? globalThis.matchMedia?.(NARROW)
    : undefined;
  const narrow = signal(query?.matches ?? false);
  if (query) {
    const listener = (event: MediaQueryListEvent) => narrow.set(event.matches);
    query.addEventListener('change', listener);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', listener));
  }
  return narrow.asReadonly();
}

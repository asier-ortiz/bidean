import { DOCUMENT, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ThemeChoice = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'bidean.theme';

/**
 * Light, dark or whatever the system prefers. The choice is kept in localStorage and applied as
 * `data-theme` on <html>; a small inline script in index.html applies it before the first paint.
 */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly systemDark = signal(false);

  readonly choice = signal<ThemeChoice>('system');

  /** Whether dark colours are in use right now, for things CSS cannot reach (the map style). */
  readonly dark = computed(() =>
    this.choice() === 'system' ? this.systemDark() : this.choice() === 'dark',
  );

  constructor() {
    if (!this.browser) {
      return;
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      this.choice.set(stored);
    }
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.systemDark.set(query?.matches ?? false);
    query?.addEventListener('change', (event) => this.systemDark.set(event.matches));
  }

  /** System → the opposite of what the system shows → back to system. */
  next(): void {
    const order: ThemeChoice[] = this.systemDark()
      ? ['system', 'light', 'dark']
      : ['system', 'dark', 'light'];
    const choice = order[(order.indexOf(this.choice()) + 1) % order.length];
    this.choice.set(choice);
    if (choice === 'system') {
      delete this.document.documentElement.dataset['theme'];
      localStorage.removeItem(STORAGE_KEY);
    } else {
      this.document.documentElement.dataset['theme'] = choice;
      localStorage.setItem(STORAGE_KEY, choice);
    }
  }
}

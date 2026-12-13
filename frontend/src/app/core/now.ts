import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** The current time as a signal, ticking every half minute in the browser, so "5 min ago" stays true. */
@Injectable({ providedIn: 'root' })
export class Now {
  readonly value = signal(Date.now());

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      setInterval(() => this.value.set(Date.now()), 30_000);
    }
  }
}

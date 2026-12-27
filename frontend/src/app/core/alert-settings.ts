import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/**
 * Where the followed roads' notifications are turned on and changed: one place, opened over whatever
 * page is shown, since they are offered wherever a road is followed and not on the home page alone.
 */
@Injectable({ providedIn: 'root' })
export class AlertSettings {
  private readonly document = inject(DOCUMENT);

  /** Whether the settings are open. */
  readonly open = signal(false);

  /**
   * What had the focus as the settings were asked for: the button pressed, or nothing in particular
   * after a click in Safari, which leaves the focus on no button. Noted there and then: a floating
   * message's button has gone by the time the settings are drawn.
   */
  opener: Element | null = null;

  show(): void {
    this.opener = this.document.activeElement;
    this.open.set(true);
  }

  hide(): void {
    this.open.set(false);
  }
}

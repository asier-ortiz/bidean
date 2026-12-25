import { Injectable, signal } from '@angular/core';

/**
 * Where the followed roads' notifications are turned on and changed: one place, opened over whatever
 * page is shown, since they are offered wherever a road is followed and not on the home page alone.
 */
@Injectable({ providedIn: 'root' })
export class AlertSettings {
  /** Whether the settings are open. */
  readonly open = signal(false);

  show(): void {
    this.open.set(true);
  }

  hide(): void {
    this.open.set(false);
  }
}

import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { IconName } from '../shared/icons';

/** What the visitor has just done, said back to them, with what they may do about it. */
export interface Confirmation {
  text: string;
  icon?: IconName;
  /** One thing to do next: undo it (`run`), or go and see it (`path`). */
  action?: { label: string; run?: () => void; path?: string };
}

/**
 * Says back what a tap has done where its result is not in sight: a road followed shows on the home
 * page, not on the list it was followed from. Shown among the page's floating notices, one at a time.
 */
@Injectable({ providedIn: 'root' })
export class Confirmations {
  private readonly subject = new Subject<Confirmation>();
  readonly said = this.subject.asObservable();

  say(confirmation: Confirmation): void {
    this.subject.next(confirmation);
  }
}

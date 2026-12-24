import { Directive, ElementRef, inject } from '@angular/core';

/**
 * A row of chips that wraps where there is room and, on a phone, is one row that a finger scrolls
 * sideways: `.swipe-row` in styles.scss, which says why and where. What a style sheet cannot do is
 * here: the chip the keyboard goes to is brought wholly into the row. A browser leaves one that
 * already shows a little where it is (Chrome, once 32 px of it show), cut by the screen's edge.
 */
@Directive({
  selector: '[bdSwipeRow]',
  host: { class: 'swipe-row', '(focusin)': 'reveal($event)' },
})
export class SwipeRow {
  private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected reveal(event: FocusEvent): void {
    const chip = event.target;
    // Only where the row scrolls, and only for the keyboard: a finger touched a chip it could see.
    if (
      chip instanceof HTMLElement &&
      this.row.scrollWidth > this.row.clientWidth &&
      chip.matches(':focus-visible')
    ) {
      // To the nearest edge, short of where the row fades (its scroll padding).
      chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
}

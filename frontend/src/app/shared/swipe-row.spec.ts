import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SwipeRow } from './swipe-row';

@Component({
  imports: [SwipeRow],
  template: `<div bdSwipeRow><a href="#one">One</a><a href="#two">Two</a></div>`,
})
class Host {}

describe('SwipeRow', () => {
  /** A row as wide as a phone, holding chips that take `content` px, and its second chip. */
  async function open(content: number) {
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const row = (fixture.nativeElement as HTMLElement).querySelector('div')!;
    // The test's document lays nothing out: the row is told how wide it and its chips are.
    Object.defineProperty(row, 'clientWidth', { value: 390 });
    Object.defineProperty(row, 'scrollWidth', { value: content });
    const chip = row.querySelectorAll('a')[1];
    chip.scrollIntoView = vi.fn();
    return { row, chip };
  }

  /** The focus arrives at the chip, from the keyboard or from a finger. */
  function focus(chip: HTMLElement, by: 'keyboard' | 'finger'): void {
    vi.spyOn(chip, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' && by === 'keyboard',
    );
    chip.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  }

  it('is a row of the kind the style sheet lays out', async () => {
    const { row } = await open(1000);
    expect(row.classList.contains('swipe-row')).toBe(true);
  });

  it('brings the chip the keyboard goes to wholly into a row that scrolls', async () => {
    const { chip } = await open(1000);
    focus(chip, 'keyboard');
    expect(chip.scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      block: 'nearest',
      inline: 'nearest',
    });
  });

  it('leaves alone a chip that a finger touched, and a row that shows all its chips', async () => {
    const scrolling = await open(1000);
    focus(scrolling.chip, 'finger');
    expect(scrolling.chip.scrollIntoView).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const wrapped = await open(390);
    focus(wrapped.chip, 'keyboard');
    expect(wrapped.chip.scrollIntoView).not.toHaveBeenCalled();
  });
});

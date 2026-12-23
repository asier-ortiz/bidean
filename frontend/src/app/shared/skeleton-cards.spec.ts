import { TestBed } from '@angular/core/testing';
import { SkeletonCards } from './skeleton-cards';

describe('SkeletonCards', () => {
  function cards(count?: number) {
    const fixture = TestBed.createComponent(SkeletonCards);
    if (count !== undefined) {
      fixture.componentRef.setInput('count', count);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('stands for three cards unless told how many', () => {
    expect(cards().querySelectorAll('.card')).toHaveLength(3);
    expect(cards(1).querySelectorAll('.card')).toHaveLength(1);
  });

  it('is for the eye alone: nothing in it is read out', () => {
    const host = cards();

    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.textContent?.trim()).toBe('');
  });
});

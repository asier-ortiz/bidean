/**
 * Slims the road's strip while it is stuck under the header: its slot takes the class `stuck`, which
 * the strip's styles answer to. What the slot loses in height it is given back as margin, so that the
 * list under it does not jump when the strip lets go of its cameras. The slot is stuck once the mark
 * placed just before it has gone above the line it sticks at; on a screen too short for the strip
 * to stick (the styles decide), it never is.
 *
 * @param mark an element in the flow right before the slot
 * @returns how to stop watching
 */
export function slimWhileStuck(mark: HTMLElement, slot: HTMLElement): () => void {
  const view = slot.ownerDocument.defaultView;
  if (!view || typeof view.IntersectionObserver === 'undefined') {
    return () => undefined;
  }
  /** Where the slot sticks, which its styles say whether it does or not. */
  const line = parseFloat(view.getComputedStyle(slot).top) || 0;

  const check = () => {
    const sticks = view.getComputedStyle(slot).position === 'sticky';
    const stuck = sticks && mark.getBoundingClientRect().top < line;
    if (stuck === slot.classList.contains('stuck')) {
      return;
    }
    if (stuck) {
      const whole = slot.offsetHeight;
      slot.classList.add('stuck');
      slot.style.marginBottom = `calc(var(--strip-gap) + ${whole - slot.offsetHeight}px)`;
    } else {
      slot.classList.remove('stuck');
      slot.style.marginBottom = '';
    }
  };

  const observer = new view.IntersectionObserver(check, { rootMargin: `-${line}px 0px 0px 0px` });
  observer.observe(mark);
  // Turning a phone makes the screen too short, or tall enough again.
  view.addEventListener('resize', check);
  return () => {
    observer.disconnect();
    view.removeEventListener('resize', check);
    slot.classList.remove('stuck');
    slot.style.marginBottom = '';
  };
}

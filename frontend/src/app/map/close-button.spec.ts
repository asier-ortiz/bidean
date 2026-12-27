import { ICONS } from '../shared/icons';
import { crossClose } from './close-button';

/** A popup as MapLibre builds it: the content it was given, and after it the button that closes it. */
function popup(button = true): HTMLElement {
  const element = document.createElement('div');
  element.className = 'maplibregl-popup';
  const content = document.createElement('div');
  content.className = 'maplibregl-popup-content';
  const name = document.createElement('strong');
  name.textContent = 'Jundiz';
  content.append(name);
  if (button) {
    const close = document.createElement('button');
    close.className = 'maplibregl-popup-close-button';
    close.type = 'button';
    close.setAttribute('aria-label', 'Cerrar');
    close.textContent = '×';
    content.append(close);
  }
  element.append(content);
  return element;
}

describe('the button that closes a popup of the map', () => {
  it("carries the page's cross in place of MapLibre's letter, and keeps its name", () => {
    const element = popup();

    crossClose(element);

    const button = element.querySelector('button')!;
    expect(button.textContent).toBe('');
    expect(button.getAttribute('aria-label')).toBe('Cerrar');
    const cross = button.querySelector('svg')!;
    // A picture of what the name already says: not read out, and no stop for the keyboard.
    expect(cross.getAttribute('aria-hidden')).toBe('true');
    expect(cross.getAttribute('focusable')).toBe('false');
    expect(cross.getAttribute('viewBox')).toBe('0 -960 960 960');
    expect(cross.querySelector('path')!.getAttribute('d')).toBe(ICONS.close);
    expect(element.querySelector('strong')!.textContent).toBe('Jundiz');
  });

  it('is given one cross, however many times its popup opens', () => {
    const element = popup();

    crossClose(element);
    crossClose(element);

    expect(element.querySelectorAll('button svg')).toHaveLength(1);
  });

  it('is nothing to dress where there is no button, or no popup yet', () => {
    const element = popup(false);

    expect(() => crossClose(element)).not.toThrow();
    expect(() => crossClose(undefined)).not.toThrow();
    expect(element.querySelector('svg')).toBeNull();
  });
});

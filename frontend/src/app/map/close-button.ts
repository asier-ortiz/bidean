import { ICONS } from '../shared/icons';

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Puts the page's cross in the button MapLibre closes a popup with, in place of its "×" of text: the
 * cross that every other button which closes something has. Its size, its colour and its ring are the
 * stylesheet's (styles.scss). MapLibre makes the button anew with every content a popup is given, so
 * this is for each time one opens.
 */
export function crossClose(popup: Element | undefined): void {
  const button = popup?.querySelector('.maplibregl-popup-close-button');
  if (!button || button.querySelector('svg')) {
    return;
  }
  const document = button.ownerDocument;
  const cross = document.createElementNS(SVG, 'svg');
  cross.setAttribute('viewBox', '0 -960 960 960');
  cross.setAttribute('aria-hidden', 'true');
  cross.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS.close);
  cross.append(path);
  button.replaceChildren(cross);
}

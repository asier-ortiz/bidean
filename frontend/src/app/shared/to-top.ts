import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  PLATFORM_ID,
  inject,
  output,
  signal,
} from '@angular/core';
import { Icon } from './icon';

/** How many screens down a page is before the way back up is offered. */
const SCREENS = 1.5;
/**
 * And how many screens a page has to be able to go down for it to be offered at all: one more, so
 * that the button stays for a screen at least. On a page that barely got that far down it showed as
 * the page touched its foot, for the last 32 px of a town's.
 */
const LONG = SCREENS + 1;

/**
 * The way back to the top of a long page: a button at the foot of the screen, once the page is a
 * screen and a half down. A province's page is five screens on a computer, and what is come back to
 * with Back is found where it was left, which may be its foot. The home page is two, and has none.
 *
 * Only where a mouse is used. The foot of a phone's screen belongs to the thumb that scrolls and,
 * on the trip page, to the button held there.
 */
@Component({
  selector: 'bd-to-top',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.shown]': 'shown()' },
  template: `
    <button
      type="button"
      (click)="go()"
      i18n-aria-label="@@shell.toTop"
      aria-label="Volver arriba"
      i18n-title="@@shell.toTop"
      title="Volver arriba"
    >
      <bd-icon name="arrow-back" />
    </button>
  `,
  styles: `
    :host {
      display: none;
    }
    @media (hover: hover) and (pointer: fine) {
      :host {
        display: block;
        position: fixed;
        right: max(1.25rem, env(safe-area-inset-right));
        // Over whatever a page holds at the foot of the screen (--bd-foot-bar, in styles.scss).
        bottom: calc(1.25rem + var(--bd-foot-bar, 0px));
        // Under the header, and under what is said in this corner (shared/live-notices), which is
        // said above it (--bd-to-top, in styles.scss).
        z-index: 4;
      }
    }
    @media print {
      :host {
        display: none;
      }
    }
    button {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 50%;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      font-size: 1.3rem;
      box-shadow: var(--mat-sys-level2);
      cursor: pointer;
      // Out of the keyboard's way too while it is not offered.
      visibility: hidden;
      opacity: 0;
      transition:
        opacity 150ms,
        visibility 150ms;

      &:hover {
        border-color: transparent;
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
      }
    }
    :host(.shown) button {
      visibility: visible;
      opacity: 1;
    }
    // The arrow that leads back, stood on end.
    bd-icon {
      transform: rotate(90deg);
    }
  `,
})
export class ToTop {
  /** The page has been sent to its top: for the shell to take the keyboard there too. */
  readonly went = output<void>();

  protected readonly shown = signal(false);
  private readonly view = isPlatformBrowser(inject(PLATFORM_ID))
    ? inject(DOCUMENT).defaultView
    : null;

  constructor() {
    const view = this.view;
    if (!view) {
      return;
    }
    const page = view.document.documentElement;
    // Looked at as the page moves: it grows as its data comes, and as a list is unfolded.
    const look = () => {
      const screen = view.innerHeight;
      this.shown.set(
        page.scrollHeight - screen >= screen * LONG && view.scrollY > screen * SCREENS,
      );
    };
    view.addEventListener('scroll', look, { passive: true });
    inject(DestroyRef).onDestroy(() => view.removeEventListener('scroll', look));
  }

  /** Gliding there, or at once for whoever has asked their system for less motion. */
  protected go(): void {
    const less = this.view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.view?.scrollTo({ top: 0, behavior: less ? 'auto' : 'smooth' });
    this.went.emit();
  }
}

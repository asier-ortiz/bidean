import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { AlertSettings } from '../core/alert-settings';
import { AlertEditor } from './alert-editor';

/**
 * The notifications' settings, over the page they were asked for from. It is the browser's own
 * dialog, as the cameras' viewer is: the keyboard stays inside it, Escape closes it and the focus
 * goes back to what opened it. On a phone it comes up from the bottom, where the thumb is.
 */
@Component({
  selector: 'bd-alert-dialog',
  imports: [AlertEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A press outside the settings closes them, for the pointer; for the keyboard the browser's own
  // dialog closes at Escape.
  host: { '(click)': 'pressed($event)' },
  template: `
    <dialog #dialog class="settings" aria-labelledby="alerts-title" (close)="closed()">
      <!-- Drawn while open only: each time it opens, the editor reads the schedule as it stands. -->
      @if (settings.open()) {
        <bd-alert-editor (closed)="settings.hide()" />
      }
    </dialog>
  `,
  styles: `
    .settings {
      box-sizing: border-box;
      width: min(30rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 2rem);
      padding: 0;
      border: 0;
      border-radius: 1rem;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);

      &::backdrop {
        background: rgb(0 0 0 / 0.6);
      }
    }
    @media (max-width: 599px) {
      .settings {
        width: 100%;
        max-width: none;
        max-height: calc(100dvh - 3rem);
        margin: auto 0 0;
        padding-bottom: env(safe-area-inset-bottom);
        border-radius: 1rem 1rem 0 0;
      }
    }
  `,
})
export class AlertDialog {
  protected readonly settings = inject(AlertSettings);
  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.settings.open()) {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  /**
   * Closed, by Escape, by its own button or from outside. The browser gives the focus back to what
   * opened the dialog, while it is still there. A floating message's button has gone by then, as has
   * a button the settings changed for another: the focus goes to the notifications' own button on
   * the page, or to the page's content. Where the focus is as this is told says nothing of that:
   * the dialog may still hold it, as it does in Safari, and the browser takes it from there a moment
   * later.
   */
  protected closed(): void {
    this.settings.hide();
    const opener = this.settings.opener;
    this.settings.opener = null;
    if (opener && opener !== this.document.body && !opener.isConnected) {
      (
        this.document.querySelector<HTMLElement>('bd-alert-button button') ??
        this.document.getElementById('main')
      )?.focus({ preventScroll: true });
    }
  }

  /** A press outside the settings lands on the dialog itself, which is its backdrop too: it closes. */
  protected pressed(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.settings.hide();
    }
  }
}

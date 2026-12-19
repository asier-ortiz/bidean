import { ChangeDetectionStrategy, Component, DOCUMENT, inject, input, signal } from '@angular/core';
import { Icon } from './icon';

/**
 * Shares the page: through the phone's own share sheet (WhatsApp, Telegram…) where there is one,
 * else by copying its address, which the button itself then says for a moment. The address leaves
 * out any incident the page points at, unless it is that incident being shared.
 */
@Component({
  selector: 'bd-share-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [attr.aria-label]="label()" [class.done]="copied()" (click)="share()">
      <bd-icon [name]="copied() ? 'check-circle' : 'share'" />
      <!-- Both texts take the same place, so that the button is as wide with either. -->
      <span class="texts">
        <span [class.away]="copied()" i18n="@@share.button">Compartir</span>
        <span [class.away]="!copied()" i18n="@@share.done">Copiado</span>
      </span>
    </button>
    <span class="visually-hidden" role="status">
      @if (copied()) {
        <ng-container i18n="@@share.copied">Enlace copiado</ng-container>
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    button {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: var(--bd-target);
      padding: 0.45rem 0.9rem;
      border-radius: 999px;
      border: 1px solid var(--bd-control-edge);
      background: none;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }

      // The address has been copied: said where the finger is, for a moment.
      &.done {
        color: var(--mat-sys-on-surface);

        bd-icon {
          color: var(--bd-ok);
        }
      }
    }
    .texts {
      display: inline-grid;

      > span {
        grid-area: 1 / 1;
      }
    }
    .away {
      visibility: hidden;
    }
  `,
})
export class ShareButton {
  /** What the share sheet calls it, such as "AP-68 ahora". */
  readonly title = input.required<string>();
  readonly text = input('');
  /** What on the page is shared, such as "incident-GUID_1"; the page itself when null. */
  readonly fragment = input<string | null>(null);
  /** Says what it shares where the page has more than one of these. */
  readonly label = input<string | null>(null);

  private readonly document = inject(DOCUMENT);
  protected readonly copied = signal(false);

  protected async share(): Promise<void> {
    const page = this.document.location.href.split('#')[0];
    const url = this.fragment() ? `${page}#${this.fragment()}` : page;
    const navigator = this.document.defaultView?.navigator;
    if (navigator?.share) {
      // Closing the sheet rejects: nothing to do.
      await navigator.share({ title: this.title(), text: this.text(), url }).catch(() => undefined);
      return;
    }
    try {
      await navigator?.clipboard.writeText(url);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      // No clipboard either (an old browser, a page not in focus): the address bar has it.
    }
  }
}

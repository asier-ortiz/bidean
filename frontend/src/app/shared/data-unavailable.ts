import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { Icon } from './icon';

/**
 * A page without its data: the server does not answer, or the connection is gone. Said in full and
 * with a way out, where a line of small red text passed for part of the page. The page asks again by
 * itself when the live stream comes back; the button is for not waiting.
 */
@Component({
  selector: 'bd-data-unavailable',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status' },
  template: `
    <bd-icon name="warning" />
    <div class="text">
      <p class="title" i18n="@@home.unavailableTitle">No podemos mostrar el tráfico ahora mismo</p>
      <p i18n="@@home.unavailable">
        No nos llegan los datos: puede ser un fallo de Bidean o de tu conexión. Lo volvemos a
        intentar cada pocos segundos.
      </p>
      <button type="button" class="button tonal" (click)="retry.emit()">
        <bd-icon name="refresh" />
        <span i18n="@@common.retry">Reintentar</span>
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 0.9rem 1rem;
      border: 1px solid var(--mat-sys-error);
      border-radius: 0.875rem;
      background: var(--mat-sys-surface-container-low);
    }
    :host > bd-icon {
      flex: none;
      margin-top: 0.1rem;
      color: var(--mat-sys-error);
      font-size: 1.5rem;
    }
    .text {
      display: grid;
      gap: 0.4rem;
      justify-items: start;
    }
    p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .title {
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-title-medium);
    }
    .button {
      margin-top: 0.25rem;
    }
  `,
})
export class DataUnavailable {
  /** The reader asks to try again now. */
  readonly retry = output<void>();
}

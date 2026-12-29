import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { TrafficFreshness } from '../core/traffic-freshness';
import { Icon } from './icon';

/**
 * Above every page while the live traffic may be out of date: the map and the lists still show the
 * last incidents known, so a visitor is told before trusting them, not only in the footer. It names
 * no cause, which Bidean cannot know: the feed stopped on 21 Dec 2026, the day the DGT, which
 * serves it, announced a cyberattack without saying which of its services it had reached.
 *
 * On a phone it says how old the data is in one line, and what that means when asked: said in
 * full it took three lines of every first screen, four in Basque, for as long as the source said
 * nothing.
 */
@Component({
  selector: 'bd-source-warning',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Polite, and always there: it may fill while a page is open, once a check finds the feed stale. -->
    <div role="status">
      @if (warning(); as warning) {
        <!-- A landmark of its own, outside the page's main one, so that no content lies outside them. -->
        <section
          class="source-warning"
          [class.open]="open()"
          i18n-aria-label="@@sourceWarning.label"
          aria-label="Advertencia sobre los datos de tráfico"
        >
          <bd-icon name="warning" />
          <p>
            <!-- One or the other, by the width of the screen and by what was asked (the styles). -->
            <span class="short" i18n="@@sourceWarning.age"
              >Los datos de tráfico son de hace {{ warning.for }}.</span
            >&ngsp;
            <span id="source-warning-full" class="full">
              @if (warning.silent) {
                <ng-container i18n="@@sourceWarning.silent"
                  >La fuente oficial lleva {{ warning.for }} sin publicar datos de tráfico nuevos:
                  puede que falten incidencias recientes y que sigan apareciendo otras ya
                  resueltas.</ng-container
                >
              } @else {
                <ng-container i18n="@@sourceWarning.unread"
                  >Bidean lleva {{ warning.for }} sin poder leer la fuente oficial de tráfico: puede
                  que falten incidencias recientes y que sigan apareciendo otras ya
                  resueltas.</ng-container
                >
              }
            </span>
          </p>
          <button
            type="button"
            class="icon-button ask"
            [attr.aria-expanded]="open()"
            aria-controls="source-warning-full"
            (click)="open.set(!open())"
            i18n-aria-label="@@sourceWarning.ask"
            aria-label="Qué significa"
          >
            <bd-icon name="help" />
          </button>
        </section>
      }
    </div>
  `,
  styles: `
    .source-warning {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      padding: 0.75rem max(1rem, env(safe-area-inset-left));
      // In light, Material's pale red under its dark one. In dark its container is a vivid red
      // (#93000a) which, as a band across every page for as long as the source says nothing,
      // shouted over all that lies under it: there it is mixed into the page's own dark, and the
      // words stay as light (12.7:1).
      background: light-dark(
        var(--mat-sys-error-container),
        color-mix(in srgb, var(--mat-sys-error-container) 35%, var(--mat-sys-surface))
      );
      color: var(--mat-sys-on-error-container);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    bd-icon {
      flex: none;
      margin-top: 0.1rem;
    }
    p {
      flex: 1;
      margin: 0;
      max-width: 70rem;
    }
    // Said in full wherever there is room, with nothing to ask.
    .short,
    .ask {
      display: none;
    }
    @media (max-width: 599px) {
      .source-warning:not(.open) .short {
        display: inline;
      }
      .source-warning:not(.open) .full {
        display: none;
      }
      // As large as a finger needs, without making the band taller than its line of words.
      .ask {
        display: grid;
        flex: none;
        margin: -0.6rem -0.5rem -0.6rem 0;
        color: inherit;

        &:hover:not(:disabled) {
          background: color-mix(in srgb, currentColor 12%, transparent);
        }
      }
    }
  `,
})
export class SourceWarning {
  private readonly traffic = inject(TrafficFreshness).traffic;
  private readonly now = inject(Now);
  private readonly formats = new Formats(currentLang());

  /** Whether what the age of the data means was asked for, where it is not said outright. */
  protected readonly open = signal(false);

  protected readonly warning = computed(() => {
    const traffic = this.traffic();
    if (!traffic?.stale || !traffic.since) {
      return null;
    }
    const minutes = (this.now.value() - Date.parse(traffic.since)) / 60_000;
    return { silent: traffic.silent, for: this.formats.duration(roughly(minutes)) };
  });
}

/**
 * "7 h", not "7 h 12 min": the warning is read out again whenever its words change, and a figure that
 * moved with the clock would be read out every minute. Whole hours, and tens of minutes under one.
 */
function roughly(minutes: number): number {
  return minutes < 60 ? Math.floor(minutes / 10) * 10 : Math.floor(minutes / 60) * 60;
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Cards still to come, where a list of incidents will be: each as tall as a card of three lines, its
 * icon and its lines as grey shapes (`.skeleton` in styles.scss, which says when they show). For the
 * eye alone: the page says in words that it is loading.
 */
@Component({
  selector: 'bd-skeleton-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @for (card of cards(); track card) {
      <div class="card skeleton-frame">
        <span class="skeleton icon"></span>
        <span class="lines">
          <span class="skeleton title"></span>
          <span class="skeleton detail"></span>
          <span class="skeleton when"></span>
        </span>
      </div>
    }
  `,
  styles: `
    // Laid out as the list of cards is, and each card as an incident's (incident-card.scss).
    :host {
      display: grid;
      gap: 0.5rem;
    }
    .card {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.75rem;
      box-sizing: border-box;
      height: 5.6875rem;
      padding: 0.75rem 0.875rem;
      border-radius: 0.875rem;
      background: var(--mat-sys-surface-container-low);
      border: 1px solid var(--mat-sys-outline-variant);
    }
    .icon {
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 50%;
    }
    .lines {
      display: grid;
      align-content: start;
      gap: 0.5rem;
      min-width: 0;
      padding-top: 0.25rem;
    }
    .title {
      width: min(14rem, 70%);
      height: 1rem;
    }
    .detail {
      width: min(18rem, 90%);
      height: 0.75rem;
    }
    .when {
      width: min(9rem, 50%);
      height: 0.75rem;
    }
  `,
})
export class SkeletonCards {
  /** How many cards to stand for: those that fill the room a list first takes, not a guess at its length. */
  readonly count = input(3);

  protected readonly cards = computed(() => Array.from({ length: this.count() }, (_, at) => at));
}

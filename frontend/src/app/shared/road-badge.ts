import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { roadNetwork } from '../core/road-code';

/**
 * A road code drawn like its road sign: blue for motorways, red for national roads. The look is the
 * global .road-badge class, which the map popups use too.
 */
@Component({
  selector: 'bd-road-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"road-badge " + network() + " " + size()',
  },
  template: `{{ code() }}`,
})
export class RoadBadge {
  readonly code = input.required<string>();
  readonly size = input<'normal' | 'large'>('normal');
  protected readonly network = computed(() => roadNetwork(this.code()));
}

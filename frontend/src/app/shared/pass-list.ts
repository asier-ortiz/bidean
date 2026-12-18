import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, input } from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MountainPass } from '../api/models';
import { Formats } from '../core/format';
import { currentLang, pagePath } from '../core/locale';
import { Now } from '../core/now';
import { passCause, passName, passStates, worstState } from '../core/passes';
import { roadSlug } from '../core/road-code';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/**
 * Mountain passes and what each allows, as the latest bulletin says: named, with their road, why
 * (when the bulletin says) and how long ago. Each may lead to its road's page.
 */
@Component({
  selector: 'bd-pass-list',
  imports: [Icon, NgTemplateOutlet, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="passes" [class.compact]="compact()">
      @for (pass of passes(); track pass.id) {
        <li [attr.data-state]="worst(pass)">
          @if (linked() && pass.road) {
            <a class="pass" [routerLink]="roadPath(pass.road)">
              <ng-container *ngTemplateOutlet="content; context: { $implicit: pass }" />
            </a>
          } @else {
            <div class="pass">
              <ng-container *ngTemplateOutlet="content; context: { $implicit: pass }" />
            </div>
          }
        </li>
      }
    </ul>

    <ng-template #content let-pass>
      <bd-icon name="ac-unit" />
      <span class="body">
        <span class="title">
          <strong>{{ name(pass) }}</strong>
          @if (showRoad() && pass.road) {
            &ngsp;<bd-road-badge [code]="pass.road" />
          }
        </span>
        &ngsp;<span class="state">{{ states(pass) }}</span>
        @if (!compact() || cause(pass)) {
          <span class="meta">
            @if (cause(pass); as cause) {
              <span>{{ cause }}</span>
            }
            @if (browser && !compact()) {
              <span i18n="@@pass.reported"
                >Boletín de {{ formats.relativeTime(pass.reportedAt, now.value()) }}</span
              >
            }
          </span>
        }
      </span>
    </ng-template>
  `,
  styleUrl: './pass-list.scss',
})
export class PassList {
  readonly passes = input.required<MountainPass[]>();
  /** On a page of several roads, which road each pass is on. */
  readonly showRoad = input(false);
  /** Each pass leads to its road's page. */
  readonly linked = input(false);
  /**
   * A row each, name and state side by side, without the bulletin's time: for the list of them all,
   * which says once when the bulletin is from.
   */
  readonly compact = input(false);

  protected readonly now = inject(Now);
  protected readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  protected readonly name = passName;
  protected readonly states = passStates;
  protected readonly worst = worstState;

  protected cause(pass: MountainPass): string | null {
    return passCause(pass.cause);
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }
}

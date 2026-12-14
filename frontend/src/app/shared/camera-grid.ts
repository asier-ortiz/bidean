import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FeatureCameraProperties } from '../api/models';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { Icon } from './icon';

/**
 * Cameras, with their latest snapshot (proxied by the API, which caches it for a
 * minute). Images reload every minute while the page is open; one opens larger in a dialog.
 */
@Component({
  selector: 'bd-camera-grid',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './camera-grid.html',
  styleUrl: './camera-grid.scss',
})
export class CameraGrid {
  readonly cameras = input<FeatureCameraProperties[]>([]);
  /** On a page of several roads, which road each camera is on. */
  readonly showRoad = input(false);

  private readonly now = inject(Now);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly formats = new Formats(currentLang());

  protected readonly broken = signal<ReadonlySet<string>>(new Set());
  protected readonly open = signal<FeatureCameraProperties | null>(null);

  /** Changes once a minute, to ask for a fresh snapshot. */
  private readonly minute = computed(() => Math.floor(this.now.value() / 60_000));

  protected image(camera: FeatureCameraProperties): string | null {
    // No snapshots in the server-rendered page: they would be a minute old by the time it is read.
    if (!this.browser) {
      return null;
    }
    return `/api/v1/cameras/${encodeURIComponent(camera.id)}/image?t=${this.minute()}`;
  }

  protected failed(camera: FeatureCameraProperties): void {
    this.broken.update((broken) => new Set(broken).add(camera.id));
  }

  protected show(camera: FeatureCameraProperties): void {
    this.open.set(camera);
    this.dialog()?.nativeElement.showModal();
  }

  protected close(): void {
    this.dialog()?.nativeElement.close();
  }

  /** Scrolls a camera into view and opens it, from the road strip. */
  reveal(id: string): void {
    const camera = this.cameras().find((candidate) => candidate.id === id);
    if (camera) {
      this.show(camera);
    }
  }
}

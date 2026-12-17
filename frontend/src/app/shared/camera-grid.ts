import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FeatureCameraProperties } from '../api/models';
import { oldSnapshot, snapshotUrl } from '../core/camera-snapshots';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { Icon } from './icon';

/**
 * Cameras, with their latest snapshot (proxied by the API) and how old it is: publishers take one
 * every few minutes, and an image is fetched again only when there is a new one. One opens larger in
 * a dialog. Cameras that have stopped publishing are left out by the page, which says how many.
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
  /** How many more cameras there are that have stopped publishing, and are not shown. */
  readonly silent = input(0);

  private readonly now = inject(Now);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly formats = new Formats(currentLang());

  protected readonly broken = signal<ReadonlySet<string>>(new Set());
  protected readonly open = signal<FeatureCameraProperties | null>(null);

  protected image(camera: FeatureCameraProperties): string | null {
    // No snapshots in the server-rendered page: they could be stale by the time it is read.
    if (!this.browser) {
      return null;
    }
    return snapshotUrl(camera, this.now.value());
  }

  /** "hace 3 min", while the snapshot's time is known. */
  protected age(camera: FeatureCameraProperties): string | null {
    const at = camera.properties.imageAt;
    return at && this.browser ? this.formats.relativeTime(at, this.now.value()) : null;
  }

  protected old(camera: FeatureCameraProperties): boolean {
    return oldSnapshot(camera, this.now.value());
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

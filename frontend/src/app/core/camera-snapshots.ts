import { computed, effect, inject, untracked } from '@angular/core';
import { FeatureCameraProperties } from '../api/models';
import { Now } from './now';

/**
 * A camera that has published nothing for this long has stopped, and is left out: a picture of the
 * road a day, or years, old says nothing of it now. The backend's catalogue counts by the same rule.
 */
export const SILENT_AFTER_MS = 24 * 60 * 60_000;

/** A snapshot older than this has its age pointed out. */
export const OLD_AFTER_MS = 60 * 60_000;

type Snapshotted = Pick<FeatureCameraProperties, 'id'> & {
  properties: Pick<FeatureCameraProperties['properties'], 'imageAt'>;
};

/** Whether a camera still publishes; one whose snapshots' time is not known yet is not left out. */
export function publishing(camera: Snapshotted, now: number): boolean {
  const at = camera.properties.imageAt;
  return at === null || now - Date.parse(at) < SILENT_AFTER_MS;
}

/** Whether a camera's latest snapshot is old enough to say so. */
export function oldSnapshot(camera: Snapshotted, now: number): boolean {
  const at = camera.properties.imageAt;
  return at !== null && now - Date.parse(at) >= OLD_AFTER_MS;
}

/**
 * A camera's latest snapshot, through the API. The snapshot's time tells one from the next, so the
 * browser fetches an image only when the camera has published a new one; without it, every minute.
 */
export function snapshotUrl(camera: Snapshotted, now: number): string {
  const at = camera.properties.imageAt;
  const version = at ? `at=${Date.parse(at) / 1000}` : `t=${Math.floor(now / 60_000)}`;
  return `/api/v1/cameras/${encodeURIComponent(camera.id)}/image?${version}`;
}

/**
 * Reads the cameras again every minute in the browser, for their snapshots' times to keep up with
 * the publishers (the API checks them every two minutes). Call from an injection context.
 */
export function reloadCamerasEveryMinute(reload: () => void): void {
  const now = inject(Now);
  const minute = computed(() => Math.floor(now.value() / 60_000));
  let first = true;
  effect(() => {
    minute();
    if (first) {
      first = false;
      return;
    }
    untracked(reload);
  });
}

import { oldSnapshot, publishing, snapshotUrl } from './camera-snapshots';

describe('camera snapshots', () => {
  const now = Date.parse('2026-12-17T10:00:00Z');
  const camera = (imageAt: string | null) => ({ id: '1:12', properties: { imageAt } });

  it('leaves out a camera that has published nothing for over a day, and only that', () => {
    expect(publishing(camera('2026-12-17T09:56:00Z'), now)).toBe(true);
    expect(publishing(camera('2026-12-16T10:30:00Z'), now)).toBe(true);
    expect(publishing(camera('2026-12-16T09:30:00Z'), now)).toBe(false);
    expect(publishing(camera('2020-06-01T10:00:00Z'), now)).toBe(false);
    // Until the API has asked its publisher, a camera is given the benefit of the doubt.
    expect(publishing(camera(null), now)).toBe(true);
  });

  it('points out a snapshot over an hour old', () => {
    expect(oldSnapshot(camera('2026-12-17T09:20:00Z'), now)).toBe(false);
    expect(oldSnapshot(camera('2026-12-17T08:30:00Z'), now)).toBe(true);
    expect(oldSnapshot(camera(null), now)).toBe(false);
  });

  it('asks for an image again only when the camera has published a new one', () => {
    const later = now + 5 * 60_000;
    expect(snapshotUrl(camera('2026-12-17T09:56:00Z'), now)).toBe(
      '/api/v1/cameras/1%3A12/image?at=1797501360',
    );
    expect(snapshotUrl(camera('2026-12-17T09:56:00Z'), later)).toBe(
      snapshotUrl(camera('2026-12-17T09:56:00Z'), now),
    );
    // Without the snapshot's time, every minute.
    expect(snapshotUrl(camera(null), now)).not.toBe(snapshotUrl(camera(null), later));
  });
});

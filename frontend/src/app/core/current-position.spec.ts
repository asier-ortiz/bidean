import { TestBed } from '@angular/core/testing';
import { CurrentPosition } from './current-position';

describe('CurrentPosition', () => {
  type Success = (position: GeolocationPosition) => void;
  type Failure = (error: GeolocationPositionError) => void;

  let asked: { success: Success; failure: Failure }[];
  let permission: PermissionState | 'missing';

  beforeEach(() => {
    asked = [];
    permission = 'prompt';
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: Success, failure: Failure) =>
          asked.push({ success, failure }),
      },
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {
        query: async () => {
          if (permission === 'missing') {
            throw new TypeError('geolocation is not a permission name here');
          }
          return { state: permission };
        },
      },
    });
  });

  afterEach(() => {
    delete (navigator as { geolocation?: unknown }).geolocation;
    delete (navigator as { permissions?: unknown }).permissions;
  });

  function answer(longitude: number, latitude: number, timestamp = Date.now()) {
    asked.at(-1)!.success({
      coords: { longitude, latitude, accuracy: 30 },
      timestamp,
    } as GeolocationPosition);
  }

  function fail(code: number) {
    asked.at(-1)!.failure({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError);
  }

  it('asks the device and keeps the position in memory only', () => {
    const here = TestBed.inject(CurrentPosition);

    here.locate();
    expect(here.state()).toBe('locating');
    answer(-2.93, 43.26, 1_000);

    expect(here.state()).toBe('located');
    expect(here.position()).toEqual({ at: [-2.93, 43.26], accuracy: 30, takenAt: 1_000 });
    // Other tests may have stored things of their own: none of them is the position.
    const stored = Object.keys(localStorage).map((key) => localStorage.getItem(key));
    expect(stored.join()).not.toContain('43.26');
  });

  it('tells a refusal from a position that did not come, keeping the last one', () => {
    const here = TestBed.inject(CurrentPosition);
    here.locate();
    answer(-2.93, 43.26);

    here.locate();
    fail(3);
    expect(here.state()).toBe('unavailable');
    expect(here.position()?.at).toEqual([-2.93, 43.26]);

    here.locate();
    fail(1);
    expect(here.state()).toBe('denied');
  });

  it('says when the browser cannot locate at all', () => {
    delete (navigator as { geolocation?: unknown }).geolocation;
    const here = TestBed.inject(CurrentPosition);

    here.locate();

    expect(here.state()).toBe('unsupported');
  });

  it('locates without asking only when the visitor allowed it before', async () => {
    const here = TestBed.inject(CurrentPosition);

    await here.locateIfAllowed();
    expect(asked).toHaveLength(0);

    permission = 'missing';
    await here.locateIfAllowed();
    expect(asked).toHaveLength(0);

    permission = 'granted';
    await here.locateIfAllowed();
    expect(asked).toHaveLength(1);
    answer(-2.93, 43.26);

    // A recent position is reused.
    await here.locateIfAllowed();
    expect(asked).toHaveLength(1);
  });
});

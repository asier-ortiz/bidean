import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { of } from 'rxjs';
import { provideApiConfiguration } from '../api/api-configuration';
import { RoadAlerts, alertSummary, alertSummaryParts, needsInstalling } from './alerts';
import { FollowedRoads } from './followed-roads';

describe('RoadAlerts', () => {
  const subscription = {
    toJSON: () => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'key', auth: 'auth' },
    }),
  };
  const swPush = {
    isEnabled: true,
    subscription: of(null),
    requestSubscription: vi.fn().mockResolvedValue(subscription),
    unsubscribe: vi.fn().mockResolvedValue(undefined),
  };
  const weekend = { days: [6, 7], from: '10:00', to: '12:00', cleared: false };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: SwPush, useValue: swPush },
      ],
    });
  });

  function subscribed(): void {
    localStorage.setItem(
      'bidean.push',
      JSON.stringify({
        id: 'sub-1',
        token: 'secret',
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      }),
    );
  }

  it('subscribes the browser when the alerts are turned on, each road in its way', async () => {
    TestBed.inject(FollowedRoads).list.set([{ road: 'AP-68', way: 'DECREASING' }, { road: 'A-8' }]);
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setRoads({
      days: [1, 2, 3, 4, 5],
      from: '07:00',
      to: '09:30',
      cleared: true,
    });
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne('/api/v1/push/subscriptions');
    request.flush({ id: 'sub-1', token: 'secret' });
    await done;

    expect(swPush.requestSubscription).toHaveBeenCalledWith({ serverPublicKey: 'server-key' });
    expect(request.request.body.alerts).toEqual([
      {
        name: 'Tus carreteras',
        legs: [
          { road: 'AP-68', from: null, to: null, direction: 'DECREASING' },
          { road: 'A-8', from: null, to: null, direction: null },
        ],
        days: [1, 2, 3, 4, 5],
        from: '07:00',
        to: '09:30',
        cleared: true,
      },
    ]);
    expect(JSON.parse(localStorage.getItem('bidean.push')!).token).toBe('secret');
  });

  it('leaves the alerts as they were when the browser refuses', async () => {
    swPush.requestSubscription.mockRejectedValueOnce(new Error('Permission denied'));
    TestBed.inject(FollowedRoads).list.set([{ road: 'AP-68' }]);
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setRoads(weekend);
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });

    await expect(done).rejects.toThrow('Permission denied');
    expect(TestBed.inject(FollowedRoads).alert()).toBeUndefined();
  });

  it('sends eight roads to an alert', async () => {
    subscribed();
    const roads = Array.from({ length: 9 }, (_, i) => ({ road: `BI-${631 + i}` }));
    TestBed.inject(FollowedRoads).list.set(roads);
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setRoads(weekend);
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne('/api/v1/push/subscriptions/sub-1');
    expect(request.request.method).toBe('PUT');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await done;

    const sent = request.request.body.alerts as { name: string; legs: { road: string }[] }[];
    expect(sent.map((alert) => alert.legs.length)).toEqual([8, 1]);
    expect(sent[1]).toEqual({
      name: 'Tus carreteras',
      legs: [{ road: 'BI-639', from: null, to: null, direction: null }],
      ...weekend,
    });
  });

  /** What is sent to the server when the alerts are saved, for a browser already subscribed. */
  async function saved(schedule: Parameters<RoadAlerts['setRoads']>[0]) {
    subscribed();
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);
    const done = alerts.setRoads(schedule);
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne('/api/v1/push/subscriptions/sub-1');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await done;
    return request.request.body.alerts as {
      legs: { road: string; direction: string | null }[];
      from: string;
      to: string;
    }[];
  }

  it('watches the roads again in the hours of the way back, those followed one way turned round', async () => {
    TestBed.inject(FollowedRoads).list.set([{ road: 'AP-68', way: 'DECREASING' }, { road: 'A-8' }]);
    const mornings = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };

    const sent = await saved({
      ...mornings,
      back: { from: '17:00', to: '19:30', reversed: true },
    });

    // Two alerts as the server knows them, each with its hours: it is told nothing of a way back.
    expect(sent).toEqual([
      {
        name: 'Tus carreteras',
        legs: [
          { road: 'AP-68', from: null, to: null, direction: 'DECREASING' },
          { road: 'A-8', from: null, to: null, direction: null },
        ],
        ...mornings,
      },
      {
        name: 'Tus carreteras',
        legs: [
          // To work towards the road's first town, home away from it.
          { road: 'AP-68', from: null, to: null, direction: 'INCREASING' },
          // Followed both ways, it is watched both ways at any hour.
          { road: 'A-8', from: null, to: null, direction: null },
        ],
        ...mornings,
        from: '17:00',
        to: '19:30',
      },
    ]);
  });

  it('watches the same way on the way back when asked to', async () => {
    TestBed.inject(FollowedRoads).list.set([{ road: 'AP-68', way: 'DECREASING' }]);

    const sent = await saved({
      ...weekend,
      back: { from: '18:00', to: '20:00', reversed: false },
    });

    expect(sent.map((alert) => [alert.from, alert.legs[0].direction])).toEqual([
      ['10:00', 'DECREASING'],
      ['18:00', 'DECREASING'],
    ]);
  });

  it('sends eight roads to an alert on the way back too', async () => {
    const roads = Array.from({ length: 9 }, (_, i) => ({ road: `BI-${631 + i}` }));
    TestBed.inject(FollowedRoads).list.set(roads);

    const sent = await saved({
      ...weekend,
      back: { from: '18:00', to: '20:00', reversed: true },
    });

    expect(sent.map((alert) => [alert.from, alert.legs.length])).toEqual([
      ['10:00', 8],
      ['10:00', 1],
      ['18:00', 8],
      ['18:00', 1],
    ]);
  });

  it('follows a road, one way or both, without asking the server while there are no alerts', async () => {
    const alerts = TestBed.inject(RoadAlerts);
    const followed = TestBed.inject(FollowedRoads);

    expect(await alerts.toggleFollow('AP-68', 'INCREASING')).toBe(true);
    await alerts.setWay('AP-68', undefined);

    expect(followed.isFollowed('AP-68')).toBe(true);
    expect(followed.wayOf('AP-68')).toBeUndefined();
    TestBed.inject(HttpTestingController).verify();
  });

  it('tells the server when a road with alerts is followed another way', async () => {
    subscribed();
    const followed = TestBed.inject(FollowedRoads);
    followed.list.set([{ road: 'AP-68' }]);
    followed.alert.set(weekend);
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setWay('AP-68', 'DECREASING');
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne('/api/v1/push/subscriptions/sub-1');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await done;

    expect(request.request.body.alerts[0].legs).toEqual([
      { road: 'AP-68', from: null, to: null, direction: 'DECREASING' },
    ]);
  });

  it('unsubscribes when the alerts are turned off', async () => {
    subscribed();
    TestBed.inject(FollowedRoads).list.set([{ road: 'AP-68' }]);
    const alerts = TestBed.inject(RoadAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setRoads(null);
    await Promise.resolve();
    const request = http.expectOne('/api/v1/push/subscriptions/sub-1');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('X-Subscription-Token')).toBe('secret');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await done;

    expect(swPush.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem('bidean.push')).toBeNull();
  });
});

describe('alertSummary', () => {
  const weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const mornings = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };

  it('gives the days as a range when they follow each other, and the hours', () => {
    expect(alertSummary(mornings, weekdays)).toBe('lun–vie 07:00–09:30');
    expect(alertSummary({ ...mornings, days: [1, 3] }, weekdays)).toBe('lun, mié 07:00–09:30');
    expect(alertSummary({ ...mornings, days: [1, 2, 3, 4, 5, 6, 7] }, weekdays)).toBe(
      'todos los días 07:00–09:30',
    );
  });

  it('adds the hours of the way back, as a part of its own', () => {
    const outAndBack = { ...mornings, back: { from: '17:00', to: '19:30', reversed: true } };

    expect(alertSummary(outAndBack, weekdays)).toBe('lun–vie 07:00–09:30 y 17:00–19:30');
    // Apart, so that a narrow screen can put it under the first.
    expect(alertSummaryParts(outAndBack, weekdays)).toEqual([
      'lun–vie 07:00–09:30',
      'y 17:00–19:30',
    ]);
    expect(alertSummaryParts(mornings, weekdays)).toEqual(['lun–vie 07:00–09:30']);
  });
});

describe('needsInstalling', () => {
  const iphone = {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15',
    platform: 'iPhone',
    maxTouchPoints: 5,
  };
  const ipad = {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 5,
  };
  const mac = { ...ipad, maxTouchPoints: 0 };
  const android = {
    userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0 Mobile',
    platform: 'Linux armv81',
    maxTouchPoints: 5,
  };

  it('is for an iPhone or an iPad showing the web in its browser', () => {
    expect(needsInstalling(iphone, false)).toBe(true);
    // An iPad says it is a Mac: its touch screen tells it from one.
    expect(needsInstalling(ipad, false)).toBe(true);
  });

  it('is not once the web is on the home screen', () => {
    expect(needsInstalling(iphone, true)).toBe(false);
    expect(needsInstalling({ ...iphone, standalone: true }, false)).toBe(false);
  });

  it('is not for a computer or an Android phone, which take alerts in the browser', () => {
    expect(needsInstalling(mac, false)).toBe(false);
    expect(needsInstalling(android, false)).toBe(false);
  });
});

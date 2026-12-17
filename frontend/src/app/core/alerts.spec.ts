import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { of } from 'rxjs';
import { provideApiConfiguration } from '../api/api-configuration';
import { RoadAlerts } from './alerts';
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

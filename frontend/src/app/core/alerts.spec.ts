import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { of } from 'rxjs';
import { provideApiConfiguration } from '../api/api-configuration';
import { TripAlerts } from './alerts';
import { FollowedRoads } from './followed-roads';
import { Trip, Trips } from './trips';

describe('TripAlerts', () => {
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
  const trip: Trip = {
    id: 't',
    name: 'Casa → trabajo',
    legs: [{ road: 'AP-68', from: 0, to: 20, direction: 'DECREASING' }],
  };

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
    TestBed.inject(Trips).list.set([trip]);
  });

  it('subscribes the browser when the first alert is turned on', async () => {
    const alerts = TestBed.inject(TripAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.set(trip, {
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
        name: 'Casa → trabajo',
        legs: [{ road: 'AP-68', from: 0, to: 20, direction: 'DECREASING' }],
        days: [1, 2, 3, 4, 5],
        from: '07:00',
        to: '09:30',
        cleared: true,
      },
    ]);
    expect(JSON.parse(localStorage.getItem('bidean.push')!).token).toBe('secret');
  });

  it('leaves the trip as it was when the browser refuses', async () => {
    swPush.requestSubscription.mockRejectedValueOnce(new Error('Permission denied'));
    const alerts = TestBed.inject(TripAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.set(trip, { days: [6, 7], from: '10:00', to: '12:00', cleared: false });
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });

    await expect(done).rejects.toThrow('Permission denied');
    expect(TestBed.inject(Trips).list()[0].alert).toBeUndefined();
  });

  it('sends the followed roads with one schedule, eight roads to an alert', async () => {
    localStorage.setItem(
      'bidean.push',
      JSON.stringify({
        id: 'sub-1',
        token: 'secret',
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      }),
    );
    const roads = Array.from({ length: 9 }, (_, i) => `BI-${631 + i}`);
    TestBed.inject(FollowedRoads).list.set(roads);
    const alerts = TestBed.inject(TripAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.setRoads({ days: [6, 7], from: '10:00', to: '12:00', cleared: false });
    await Promise.resolve();
    http.expectOne('/api/v1/push/key').flush({ publicKey: 'server-key' });
    await new Promise((resolve) => setTimeout(resolve));
    const request = http.expectOne('/api/v1/push/subscriptions/sub-1');
    expect(request.request.method).toBe('PUT');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await done;

    const sent = request.request.body.alerts as { name: string; legs: { road: string }[] }[];
    expect(sent.map((alert) => alert.name)).toEqual(['Tus carreteras', 'Tus carreteras']);
    expect(sent.map((alert) => alert.legs.length)).toEqual([8, 1]);
    expect(sent[1]).toEqual({
      name: 'Tus carreteras',
      legs: [{ road: 'BI-639', from: null, to: null, direction: null }],
      days: [6, 7],
      from: '10:00',
      to: '12:00',
      cleared: false,
    });
  });

  it('follows a road without asking the server while the followed roads have no alerts', async () => {
    const alerts = TestBed.inject(TripAlerts);

    expect(await alerts.toggleFollow('AP-68')).toBe(true);

    expect(TestBed.inject(FollowedRoads).isFollowed('AP-68')).toBe(true);
    TestBed.inject(HttpTestingController).verify();
  });

  it('unsubscribes when the last alert is turned off', async () => {
    localStorage.setItem(
      'bidean.push',
      JSON.stringify({
        id: 'sub-1',
        token: 'secret',
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      }),
    );
    const alerts = TestBed.inject(TripAlerts);
    const http = TestBed.inject(HttpTestingController);

    const done = alerts.set(trip, null);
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

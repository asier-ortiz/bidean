import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { of } from 'rxjs';
import { provideApiConfiguration } from '../api/api-configuration';
import { TripAlerts } from './alerts';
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
    legs: [{ road: 'AP-68', from: 0, to: 20 }],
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
        legs: [{ road: 'AP-68', from: 0, to: 20 }],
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

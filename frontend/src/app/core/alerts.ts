import { DOCUMENT, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { Api } from '../api/api';
import { key } from '../api/fn/alerts/key';
import { subscribe } from '../api/fn/alerts/subscribe';
import { test } from '../api/fn/alerts/test';
import { unsubscribe } from '../api/fn/alerts/unsubscribe';
import { update } from '../api/fn/alerts/update';
import { Alert } from '../api/models';
import { currentLang } from './locale';
import { Trip, TripAlert, Trips } from './trips';

const STORAGE_KEY = 'bidean.push';

/** The server's handle on this browser's subscription: shown once, kept only here. */
interface Registration {
  id: string;
  token: string;
  endpoint: string;
}

export type AlertsAvailability = 'unsupported' | 'blocked' | 'available';

/**
 * Web Push alerts for the visitor's trips. One push subscription per browser carries the alerts of
 * every trip that has them; it is created the first time one is turned on (when the browser asks for
 * permission) and removed when the last one is turned off.
 */
@Injectable({ providedIn: 'root' })
export class TripAlerts {
  private readonly swPush = inject(SwPush);
  private readonly api = inject(Api);
  private readonly trips = inject(Trips);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  private publicKey?: Promise<string>;

  private readonly permission = signal<NotificationPermission | null>(
    this.browser && typeof Notification !== 'undefined' ? Notification.permission : null,
  );

  /** Whether alerts can be offered here: a service worker (production build) and the Push API. */
  readonly availability = computed<AlertsAvailability>(() => {
    if (!this.browser || !this.swPush.isEnabled || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return this.permission() === 'denied' ? 'blocked' : 'available';
  });

  readonly busy = signal(false);

  /** Fetches the server key ahead of time, so the permission prompt follows the click at once. */
  prepare(): void {
    if (this.availability() === 'available') {
      void this.serverKey();
    }
  }

  /**
   * Turns a trip's alerts on, changes them, or turns them off (null). If the browser or the server
   * refuses (permission denied, offline), the trip keeps the alerts it had, so it never shows a
   * schedule nothing is listening to.
   */
  async set(trip: Trip, alert: TripAlert | null): Promise<void> {
    this.busy.set(true);
    const previous = this.trips.list().find((existing) => existing.id === trip.id)?.alert;
    try {
      this.trips.save({ ...trip, alert: alert ?? undefined });
      await this.sync();
    } catch (error) {
      this.trips.save({ ...trip, alert: previous });
      throw error;
    } finally {
      this.busy.set(false);
      if (typeof Notification !== 'undefined') {
        this.permission.set(Notification.permission);
      }
    }
  }

  /** Sends the alerts of every trip to the server, subscribing or unsubscribing as needed. */
  async sync(): Promise<void> {
    const alerts = this.alerts();
    const registration = this.registration();
    if (alerts.length === 0) {
      if (registration) {
        await firstValueFrom(
          this.api.invoke(unsubscribe, {
            id: registration.id,
            'X-Subscription-Token': registration.token,
          }),
        ).catch(() => undefined);
        await this.swPush.unsubscribe().catch(() => undefined);
        this.store(null);
      }
      return;
    }
    const subscription =
      (await firstValueFrom(this.swPush.subscription)) ??
      (await this.swPush.requestSubscription({ serverPublicKey: await this.serverKey() }));
    const { endpoint, keys } = subscription.toJSON();
    if (!endpoint || !keys?.['p256dh'] || !keys['auth']) {
      throw new Error('The browser gave an incomplete push subscription');
    }
    if (registration && registration.endpoint === endpoint) {
      try {
        await firstValueFrom(
          this.api.invoke(update, {
            id: registration.id,
            'X-Subscription-Token': registration.token,
            body: { lang: this.lang, alerts },
          }),
        );
        return;
      } catch (error) {
        // The server forgot it (removed after failures): subscribe again below.
        if (!(error instanceof HttpErrorResponse && error.status === 404)) {
          throw error;
        }
      }
    }
    const created = await firstValueFrom(
      this.api.invoke(subscribe, {
        body: {
          endpoint,
          keys: { p256dh: keys['p256dh'], auth: keys['auth'] },
          lang: this.lang,
          alerts,
        },
      }),
    );
    this.store({ id: created.id, token: created.token, endpoint });
  }

  /** Asks the server for a notification now. */
  async test(): Promise<void> {
    const registration = this.registration();
    if (registration) {
      await firstValueFrom(
        this.api.invoke(test, { id: registration.id, 'X-Subscription-Token': registration.token }),
      );
    }
  }

  private alerts(): Alert[] {
    return this.trips
      .list()
      .filter((trip) => trip.alert)
      .map((trip) => ({
        name: trip.name,
        legs: trip.legs,
        days: trip.alert!.days,
        from: trip.alert!.from,
        to: trip.alert!.to,
        cleared: trip.alert!.cleared,
      }));
  }

  private serverKey(): Promise<string> {
    this.publicKey ??= firstValueFrom(this.api.invoke(key)).then((answer) => answer.publicKey);
    return this.publicKey;
  }

  private registration(): Registration | null {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Registration | null;
    } catch {
      return null;
    }
  }

  private store(registration: Registration | null): void {
    if (registration) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(registration));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
}

/** Mondays to Fridays, morning rush hour: the commute most trips are. */
export const DEFAULT_ALERT: TripAlert = {
  days: [1, 2, 3, 4, 5],
  from: '07:00',
  to: '09:30',
  cleared: true,
};

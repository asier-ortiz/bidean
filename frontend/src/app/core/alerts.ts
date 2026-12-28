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
import { Alert, Leg as ApiLeg } from '../api/models';
import { currentLang } from './locale';
import { FollowedRoad, FollowedRoads } from './followed-roads';
import { AlertSchedule, Leg, WayBack } from './legs';
import { Way, oppositeWay } from './ways';

const STORAGE_KEY = 'bidean.push';

/** The server's handle on this browser's subscription: shown once, kept only here. */
interface Registration {
  id: string;
  token: string;
  endpoint: string;
}

/**
 * 'install': an iPhone or iPad showing the web in its browser, where alerts only reach a web that
 * has been added to the home screen. 'unsupported': any other browser that cannot take them, which
 * on a computer is a private window or an old browser, and on a phone a page opened inside another
 * application.
 */
export type AlertsAvailability = 'unsupported' | 'install' | 'blocked' | 'available';

/**
 * Whether this is an iPhone or iPad that has not installed the web. An iPad says it is a Mac, and is
 * told from one by its touch screen.
 */
export function needsInstalling(
  device: { userAgent: string; platform: string; maxTouchPoints: number; standalone?: boolean },
  standaloneDisplay: boolean,
): boolean {
  const apple =
    /iPhone|iPad|iPod/.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
  return apple && !standaloneDisplay && device.standalone !== true;
}

/** The name followed roads' alerts go by, which the notifications show after the kilometre. */
const ROADS_ALERT_NAME = $localize`:@@alerts.roadsName:Tus carreteras`;

/** The most stretches one alert takes. */
const LEGS_PER_ALERT = 8;

/**
 * Web Push alerts for the visitor's followed roads, each one way or both. One push subscription per
 * browser carries them; it is created when the alerts are turned on (when the browser asks for
 * permission) and removed when they are turned off. The roads share one schedule, sent as one alert
 * per eight roads, the most stretches an alert takes, and as many again for the hours of the way
 * back, when there are any.
 */
@Injectable({ providedIn: 'root' })
export class RoadAlerts {
  private readonly swPush = inject(SwPush);
  private readonly api = inject(Api);
  private readonly followed = inject(FollowedRoads);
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
      return this.browser && this.onUninstalledIos() ? 'install' : 'unsupported';
    }
    return this.permission() === 'denied' ? 'blocked' : 'available';
  });

  readonly busy = signal(false);

  private onUninstalledIos(): boolean {
    const view = this.document.defaultView;
    return (
      !!view &&
      needsInstalling(
        view.navigator,
        view.matchMedia?.('(display-mode: standalone)').matches ?? false,
      )
    );
  }

  /** Fetches the server key ahead of time, so the permission prompt follows the click at once. */
  prepare(): void {
    if (this.availability() === 'available') {
      void this.serverKey();
    }
  }

  /**
   * Turns the followed roads' alerts on, changes them, or turns them off (null). If the browser or
   * the server refuses (permission denied, offline), the roads keep the alerts they had, so they
   * never show a schedule nothing is listening to.
   */
  async setRoads(alert: AlertSchedule | null): Promise<void> {
    this.busy.set(true);
    const previous = this.followed.alert();
    try {
      this.followed.setAlert(alert ?? undefined);
      await this.sync();
    } catch (error) {
      this.followed.setAlert(previous);
      throw error;
    } finally {
      this.busy.set(false);
      if (typeof Notification !== 'undefined') {
        this.permission.set(Notification.permission);
      }
    }
  }

  /**
   * Follows or unfollows a road, and tells the server when the followed roads have alerts. Should
   * that fail (offline), the road is still followed here and the next change sends it.
   */
  async toggleFollow(road: string, way?: Way): Promise<boolean> {
    const following = !this.followed.isFollowed(road);
    if (following) {
      if (!this.followed.follow(road, way)) {
        return false;
      }
    } else {
      this.followed.unfollow(road);
    }
    await this.syncIfAlerted();
    return true;
  }

  /** Follows again a road just unfollowed, where it was in the list, and tells the server. */
  async refollow(followed: FollowedRoad, at: number): Promise<boolean> {
    const restored = this.followed.restore(followed, at);
    await this.syncIfAlerted();
    return restored;
  }

  /** Follows a followed road one way, or both (undefined), and tells the server, like following. */
  async setWay(road: string, way: Way | undefined): Promise<void> {
    this.followed.setWay(road, way);
    await this.syncIfAlerted();
  }

  /**
   * Follows the roads of a drive, each along the stretch driven, and tells the server like following
   * one. One already followed along less than the drive needs is widened; the rest stay as they are.
   *
   * @returns the roads newly followed or widened
   */
  async followTrip(roads: readonly FollowedRoad[]): Promise<string[]> {
    const changed = this.followed.followAll(roads);
    if (changed.length > 0) {
      await this.syncIfAlerted();
    }
    return changed;
  }

  /** Follows the whole of a road followed along a stretch, and tells the server, like following. */
  async followWhole(road: string): Promise<void> {
    this.followed.setWhole(road);
    await this.syncIfAlerted();
  }

  private async syncIfAlerted(): Promise<void> {
    if (this.followed.alert()) {
      await this.sync().catch(() => undefined);
    }
  }

  /** Sends the followed roads' alerts to the server, subscribing or unsubscribing as needed. */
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

  /**
   * The schedule as the server takes it: the followed roads, eight to an alert, in the hours of the
   * way out; and, where there is a way back, the same roads again in its hours, those followed one
   * way turned round when it asks for that.
   */
  private alerts(): Alert[] {
    const schedule = this.followed.alert();
    if (!schedule) {
      return [];
    }
    const { back, ...out } = schedule;
    const legs = this.followed.legs();
    const alerts = eightToAnAlert(legs, out);
    if (back) {
      alerts.push(
        ...eightToAnAlert(back.reversed ? legs.map(turnedRound) : legs, {
          ...out,
          from: back.from,
          to: back.to,
        }),
      );
    }
    return alerts;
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

/** A stretch as the server takes it: without a way, it says so. */
function apiLeg(leg: Leg): ApiLeg {
  return { road: leg.road, from: leg.from, to: leg.to, direction: leg.direction ?? null };
}

/** The same stretch, gone along the other way; one gone along both ways stays as it is. */
function turnedRound(leg: Leg): Leg {
  return leg.direction ? { ...leg, direction: oppositeWay(leg.direction) } : leg;
}

function eightToAnAlert(legs: readonly Leg[], hours: Omit<AlertSchedule, 'back'>): Alert[] {
  const alerts: Alert[] = [];
  for (let start = 0; start < legs.length; start += LEGS_PER_ALERT) {
    alerts.push({
      name: ROADS_ALERT_NAME,
      legs: legs.slice(start, start + LEGS_PER_ALERT).map(apiLeg),
      ...hours,
    });
  }
  return alerts;
}

/** Evening rush hour: what the way back is proposed with, for the way out of the mornings. */
export const DEFAULT_WAY_BACK: WayBack = { from: '17:00', to: '19:30', reversed: true };

/** Mondays to Fridays, morning rush hour: when most people drive to work. */
export const DEFAULT_ALERT: AlertSchedule = {
  days: [1, 2, 3, 4, 5],
  from: '07:00',
  to: '09:30',
  cleared: true,
};

/**
 * "lun–vie 07:00–09:30": the days as a range when they follow each other, then the hours; and, with
 * a way back, "y 17:00–19:30" as a second part, which a narrow screen may put under the first.
 */
export function alertSummaryParts(alert: AlertSchedule, weekdays: readonly string[]): string[] {
  const days = [...alert.days].sort();
  const consecutive = days.every((day, i) => i === 0 || day === days[i - 1] + 1);
  const names =
    days.length === 7
      ? $localize`:@@alerts.everyDay:todos los días`
      : consecutive && days.length > 2
        ? `${weekdays[days[0] - 1]}–${weekdays[days[days.length - 1] - 1]}`
        : days.map((day) => weekdays[day - 1]).join(', ');
  const out = `${names} ${alert.from}–${alert.to}`;
  if (!alert.back) {
    return [out];
  }
  const back = `${alert.back.from}–${alert.back.to}`;
  return [out, $localize`:@@alerts.andBack:y ${back}:hours:`];
}

/** The same in one line: "lun–vie 07:00–09:30 y 17:00–19:30". */
export function alertSummary(alert: AlertSchedule, weekdays: readonly string[]): string {
  return alertSummaryParts(alert, weekdays).join(' ');
}

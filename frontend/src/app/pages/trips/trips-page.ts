import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Api } from '../../api/api';
import { roads } from '../../api/fn/roads/roads';
import { IncidentStore } from '../../core/incident-store';
import { currentLang, pagePath } from '../../core/locale';
import { Seo } from '../../core/seo';
import { TripAlerts } from '../../core/alerts';
import { Trip, Trips, decodeLeg, sameLegs, shareParams, tripFromParams } from '../../core/trips';
import { AlertEditor } from '../../shared/alert-editor';
import { Icon } from '../../shared/icon';
import { QrCode } from '../../shared/qr-code';
import { TripCard } from '../../shared/trip-card';
import { TripDraft, TripEditor } from './trip-editor';

/**
 * The visitor's trips: create, edit, share and remove them. A shared link opens this page with the
 * trip in its query parameters (`?n=Name&r=AP-68:0-20&r=A-8`), and `?add=AP-8` starts a new trip
 * with that road, from a road's page.
 */
@Component({
  selector: 'bd-trips-page',
  imports: [AlertEditor, Icon, QrCode, TripCard, TripEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trips-page.html',
  styleUrl: './trips-page.scss',
})
export class TripsPage {
  protected readonly trips = inject(Trips);
  private readonly alerts = inject(TripAlerts);
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(Seo);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  private readonly qrDialog = viewChild<ElementRef<HTMLDialogElement>>('qrDialog');

  /** Loads the incidents the cards need. */
  private readonly store = inject(IncidentStore);

  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  /** A trip someone shared, from the link's parameters. */
  protected readonly shared = computed(() =>
    tripFromParams(this.query().get('n'), this.query().getAll('r')),
  );
  protected readonly sharedSaved = computed(() => {
    const shared = this.shared();
    return !!shared && this.trips.list().some((trip) => sameLegs(trip, shared));
  });

  protected readonly editing = signal<Trip | TripDraft | null>(null);
  protected readonly qr = signal<Trip | null>(null);
  protected readonly copied = signal<string | null>(null);
  protected readonly removed = signal<{ trip: Trip; index: number } | null>(null);
  protected readonly full = signal(false);
  /** The trip whose alerts are being edited. */
  protected readonly alerting = signal<string | null>(null);
  private removedTimer?: ReturnType<typeof setTimeout>;

  /** Some stretch is taken one way, and is named after the town it heads for. */
  private readonly oneWay = computed(() =>
    [...this.trips.list(), this.shared()].some((trip) => trip?.legs.some((leg) => leg.direction)),
  );
  /** The catalogue is only needed while editing, and to name the way of a stretch. */
  protected readonly roads = rxResource({
    params: () => (this.editing() || this.oneWay() ? true : undefined),
    stream: () => this.api.invoke(roads),
  });
  protected readonly roadList = computed(() => (this.roads.hasValue() ? this.roads.value() : []));

  constructor() {
    effect(() => {
      const shared = this.shared();
      if (shared) {
        this.seo.update({
          page: 'trips',
          title: $localize`:@@trips.sharedTitle:Trayecto compartido: ${shared.name}:name:`,
          description: $localize`:@@trips.sharedDescription:Cómo está ahora el trayecto ${shared.name}:name: en las carreteras vascas.`,
        });
      } else {
        this.seo.update({
          page: 'trips',
          title: $localize`:@@trips.title:Mis trayectos`,
          description: $localize`:@@trips.description:Guarda los tramos de carretera que recorres a menudo y mira de un vistazo si hay algo en tu camino.`,
        });
      }
    });

    // ?add=AP-8:11-25 opens the editor with that stretch, once the stored trips are known.
    effect(() => {
      const add = this.query().get('add');
      const leg = add ? decodeLeg(add) : null;
      if (leg && this.trips.loaded()) {
        this.editing.set({ name: '', legs: [leg] });
        void this.router.navigate([], {
          queryParams: { add: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
  }

  protected startNew(): void {
    this.full.set(false);
    this.editing.set({ name: '', legs: [] });
  }

  protected edit(trip: Trip): void {
    this.editing.set(trip);
  }

  protected save(draft: TripDraft): void {
    const trip: Trip = draft.id
      ? {
          id: draft.id,
          name: draft.name.trim() || draft.legs.map((leg) => leg.road).join(' · '),
          legs: draft.legs,
        }
      : this.trips.create(draft.name, draft.legs);
    const previous = this.trips.list().find((existing) => existing.id === trip.id);
    if (this.trips.save({ ...trip, alert: previous?.alert })) {
      this.editing.set(null);
      this.syncAlerts();
    } else {
      this.full.set(true);
    }
  }

  protected saveShared(shared: Trip): void {
    if (this.trips.save(this.trips.create(shared.name, shared.legs))) {
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    } else {
      this.full.set(true);
    }
  }

  protected dismissShared(): void {
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected remove(trip: Trip, index: number): void {
    this.trips.remove(trip.id);
    this.syncAlerts();
    this.removed.set({ trip, index });
    clearTimeout(this.removedTimer);
    this.removedTimer = setTimeout(() => this.removed.set(null), 8000);
  }

  protected undo(): void {
    const removed = this.removed();
    if (removed) {
      this.trips.restore(removed.trip, removed.index);
      this.removed.set(null);
      this.syncAlerts();
    }
  }

  /** Keeps the server's copy of the alerts in step with the trips; nothing to do without alerts. */
  private syncAlerts(): void {
    if (this.trips.list().some((trip) => trip.alert) || localStorage.getItem('bidean.push')) {
      this.alerts.sync().catch(() => undefined);
    }
  }

  /** The link that opens a trip on someone else's phone. */
  protected link(trip: Trip): string {
    const url = new URL(pagePath('trips', this.lang), this.document.baseURI);
    for (const [key, value] of Object.entries(shareParams(trip))) {
      for (const item of Array.isArray(value) ? value : [value]) {
        url.searchParams.append(key, item);
      }
    }
    return url.href;
  }

  /** The system share sheet where there is one (phones), the clipboard elsewhere. */
  protected async share(trip: Trip): Promise<void> {
    if (!this.browser) {
      return;
    }
    const url = this.link(trip);
    const navigator = this.document.defaultView?.navigator;
    if (navigator?.share) {
      try {
        await navigator.share({ title: trip.name, url });
      } catch {
        // Closed without sharing.
      }
      return;
    }
    try {
      await navigator?.clipboard.writeText(url);
      this.copied.set(trip.id);
      setTimeout(() => this.copied.set(null), 4000);
    } catch {
      this.showQr(trip);
    }
  }

  protected showQr(trip: Trip): void {
    this.qr.set(trip);
    this.qrDialog()?.nativeElement.showModal();
  }

  protected closeQr(): void {
    this.qrDialog()?.nativeElement.close();
  }
}

import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LiveMessage } from '../api/models';
import { LiveUpdates } from './live';

/** Stands in for the browser's EventSource, which the test DOM does not have. */
class FakeEventSource {
  static readonly CLOSED = 2;
  static last?: FakeEventSource;
  static readonly opened: FakeEventSource[] = [];

  readyState = 1;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private readonly listeners = new Map<string, (event: MessageEvent<string>) => void>();

  constructor(readonly url: string) {
    FakeEventSource.last = this;
    FakeEventSource.opened.push(this);
  }

  /** The name the page gave this stream. */
  get stream(): string {
    return new URL(this.url, 'http://localhost').searchParams.get('stream') ?? '';
  }

  addEventListener(kind: string, listener: (event: MessageEvent<string>) => void): void {
    this.listeners.set(kind, listener);
  }

  close(): void {
    this.closed = true;
  }

  emit(message: LiveMessage): void {
    this.listeners.get(message.kind)?.(
      new MessageEvent(message.kind, { data: JSON.stringify(message) }),
    );
  }
}

describe('LiveUpdates', () => {
  let beacons: string[];

  beforeEach(() => {
    vi.stubGlobal('EventSource', FakeEventSource);
    FakeEventSource.last = undefined;
    FakeEventSource.opened.length = 0;
    beacons = [];
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: (url: string) => beacons.push(url) > 0,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    // Back to the document's own answer, for the tests that follow.
    Reflect.deleteProperty(document, 'visibilityState');
  });

  /** Hides or shows the tab, as switching to another one and back does. */
  function show(visible: boolean): void {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (visible ? 'visible' : 'hidden'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  async function connect(): Promise<LiveUpdates> {
    const live = TestBed.inject(LiveUpdates);
    await TestBed.inject(ApplicationRef).whenStable();
    await Promise.resolve();
    return live;
  }

  it('opens the stream once the app is stable', async () => {
    const live = await connect();

    expect(FakeEventSource.last?.url).toMatch(/^\/api\/v1\/live\?stream=[0-9a-f]{32}$/);
    FakeEventSource.last!.onopen!();
    expect(live.status()).toBe('live');
    // The data that came with the page is current: nothing is asked for again.
    expect(live.revision()).toBe(0);
  });

  it('has every page ask for its data again when the browser brought the page back', async () => {
    // Back or Forward: the browser may show its own copy of the page, with the data of that moment.
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { type: 'back_forward' } as PerformanceNavigationTiming,
    ]);

    const live = await connect();

    expect(live.revision()).toBe(1);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('tells the server at once when a hidden tab closes its stream', async () => {
    const live = await connect();
    const source = FakeEventSource.last!;
    source.onopen!();

    show(false);

    expect(source.closed).toBe(true);
    expect(beacons).toEqual([`/api/v1/live/${source.stream}/close`]);
    expect(live.status()).toBe('off');
  });

  it('opens a stream under a new name when the tab comes back', async () => {
    await connect();
    const first = FakeEventSource.last!;

    show(false);
    show(true);

    const second = FakeEventSource.last!;
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(second.closed).toBe(false);
    // Its own name: the goodbye for the first stream cannot end the second, whichever arrives first.
    expect(second.stream).not.toBe(first.stream);
    expect(beacons).toEqual([`/api/v1/live/${first.stream}/close`]);
  });

  it('says goodbye only once for a tab hidden twice', async () => {
    await connect();

    show(false);
    show(false);

    expect(beacons).toHaveLength(1);
  });

  it('asks the browser to keep the goodbye alive where there are no beacons', async () => {
    Reflect.deleteProperty(navigator, 'sendBeacon');
    const fetched = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetched);
    await connect();
    const source = FakeEventSource.last!;

    show(false);

    expect(fetched).toHaveBeenCalledWith(`/api/v1/live/${source.stream}/close`, {
      method: 'POST',
      keepalive: true,
    });
  });

  it('moves the revision on every publication, and passes every message on', async () => {
    const live = await connect();
    const received: string[] = [];
    live.messages.subscribe((message) => received.push(message.kind));

    FakeEventSource.last!.emit({ kind: 'incident-updated', id: 'GUID_1' });
    FakeEventSource.last!.emit({
      kind: 'publication',
      publishedAt: '2026-12-13T10:00:00Z',
      opened: 0,
      updated: 1,
      cleared: 0,
      active: 100,
    });

    expect(received).toEqual(['incident-updated', 'publication']);
    expect(live.revision()).toBe(1);
  });

  it('catches up after reconnecting, since events may have been missed', async () => {
    const live = await connect();
    const source = FakeEventSource.last!;

    source.onopen!();
    source.onerror!();
    expect(live.status()).toBe('lost');
    source.onopen!();

    expect(live.revision()).toBe(1);
  });

  it('catches up when the stream first opens after failing: the page may have loaded with nothing', async () => {
    const live = await connect();
    const source = FakeEventSource.last!;

    // The server was away as the page loaded, and came back.
    source.onerror!();
    expect(live.revision()).toBe(0);
    source.onopen!();

    expect(live.revision()).toBe(1);
  });

  it('has nothing to catch up on when the stream opens at once', async () => {
    const live = await connect();

    FakeEventSource.last!.onopen!();

    expect(live.revision()).toBe(0);
  });

  it('has every page ask again when the reader asks to', async () => {
    const live = await connect();

    live.catchUp();

    expect(live.revision()).toBe(1);
  });
});

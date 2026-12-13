import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LiveMessage } from '../api/models';
import { LiveUpdates } from './live';

/** Stands in for the browser's EventSource, which the test DOM does not have. */
class FakeEventSource {
  static readonly CLOSED = 2;
  static last?: FakeEventSource;

  readyState = 1;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private readonly listeners = new Map<string, (event: MessageEvent<string>) => void>();

  constructor(readonly url: string) {
    FakeEventSource.last = this;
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
  beforeEach(() => {
    vi.stubGlobal('EventSource', FakeEventSource);
    FakeEventSource.last = undefined;
  });

  afterEach(() => vi.unstubAllGlobals());

  async function connect(): Promise<LiveUpdates> {
    const live = TestBed.inject(LiveUpdates);
    await TestBed.inject(ApplicationRef).whenStable();
    await Promise.resolve();
    return live;
  }

  it('opens the stream once the app is stable', async () => {
    const live = await connect();

    expect(FakeEventSource.last?.url).toBe('/api/v1/live');
    FakeEventSource.last!.onopen!();
    expect(live.status()).toBe('live');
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
});

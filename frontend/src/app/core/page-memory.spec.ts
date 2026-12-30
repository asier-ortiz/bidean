import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { PageMemory, pageMemory } from './page-memory';

interface State {
  unfolded: boolean;
}

describe('pageMemory', () => {
  /** How the router got to what it shows: the navigation under way, and the last one that ended. */
  const current = signal<{ trigger: string } | null>(null);
  const last = signal<{ trigger: string } | null>(null);

  function open(): PageMemory<State> {
    return TestBed.runInInjectionContext(() => pageMemory<State>('bideanTest'));
  }

  beforeEach(() => {
    current.set(null);
    last.set(null);
    history.replaceState(null, '');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: Router,
          useValue: { currentNavigation: current, lastSuccessfulNavigation: last },
        },
      ],
    });
  });

  it('opens a page as new from a link, whatever its entry of the history holds', () => {
    history.replaceState({ bideanTest: { unfolded: true } }, '');
    current.set({ trigger: 'imperative' });
    expect(open().saved).toBeNull();
  });

  it('brings a page back as it was left, with Back or Forward', () => {
    history.replaceState({ bideanTest: { unfolded: true } }, '');
    current.set({ trigger: 'popstate' });
    const memory = open();
    expect(memory.saved).toEqual({ unfolded: true });

    // The same once the router is done, when a page that waited for its data starts over.
    last.set(current());
    current.set(null);
    expect(memory.saved).toEqual({ unfolded: true });

    // And as new again when the same page goes on to show something else from a link.
    last.set({ trigger: 'imperative' });
    expect(memory.saved).toBeNull();
  });

  it('keeps what the visitor changes, in every entry the page comes to stand on', () => {
    history.replaceState({ navigationId: 1 }, '');
    const memory = open();
    const unfolded = signal(false);
    TestBed.runInInjectionContext(() => memory.keep(() => ({ unfolded: unfolded() })));
    TestBed.tick();
    expect(history.state).toEqual({ navigationId: 1, bideanTest: { unfolded: false } });

    unfolded.set(true);
    TestBed.tick();
    expect(history.state).toEqual({ navigationId: 1, bideanTest: { unfolded: true } });

    // An incident picked on the page: an entry of its own, which the router writes with nothing kept.
    history.pushState({ navigationId: 2 }, '');
    last.set({ trigger: 'imperative' });
    TestBed.tick();
    expect(history.state).toEqual({ navigationId: 2, bideanTest: { unfolded: true } });
  });
});

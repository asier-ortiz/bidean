import { TestBed } from '@angular/core/testing';
import {
  NavigationEnd,
  NavigationStart,
  Router,
  type Event as RouterEvent,
  Scroll,
} from '@angular/router';
import { Subject } from 'rxjs';
import { RETURN_HOLD_MS, holdScrollOnReturn } from './scroll-return';

describe('holdScrollOnReturn', () => {
  let events: Subject<RouterEvent>;
  /** Tells the page's length has changed, as the browser would; null while nothing watches it. */
  let grow: (() => void) | null;
  /** How far down the page can go: the test's document lays nothing out. */
  let room: number;
  let scrollTo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    events = new Subject<RouterEvent>();
    grow = null;
    room = 0;
    let top = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly told: () => void) {}
        observe(): void {
          grow = this.told;
          // The first word comes at once, as a browser's does.
          this.told();
        }
        disconnect(): void {
          grow = null;
        }
      },
    );
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => top);
    scrollTo = vi.fn((to: ScrollToOptions) => {
      top = Math.min(to.top ?? 0, room);
    });
    vi.stubGlobal('scrollTo', scrollTo);
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { events } }] });
    TestBed.runInInjectionContext(() => holdScrollOnReturn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** The router has shown a page: come back to, which it left `top` px down, or opened by a link. */
  function shown(top: number | null): void {
    events.next(
      new Scroll(
        new NavigationEnd(2, '/puertos', '/puertos'),
        top === null ? null : [0, top],
        null,
      ),
    );
  }

  it('puts a page come back to where it was left, as soon as it is long enough', () => {
    // The page has asked for its list again: it is a heading over a "loading", 400 px of it to go.
    room = 400;
    shown(1200);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 1200, behavior: 'instant' });
    expect(window.scrollY).toBe(400);

    // Half the list: still short.
    room = 900;
    grow!();
    expect(window.scrollY).toBe(900);

    room = 3000;
    grow!();
    expect(window.scrollY).toBe(1200);

    // There already, a page that grows further on is left alone.
    scrollTo.mockClear();
    room = 3400;
    grow!();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('puts it back when what arrives above has moved it', () => {
    room = 3000;
    shown(1200);
    // A warning drawn above what is in sight: the browser moves the page by its height.
    window.scrollTo({ top: 1266 });
    grow!();
    expect(window.scrollY).toBe(1200);
  });

  it('leaves the page to the visitor from their first touch', () => {
    room = 400;
    shown(1200);
    window.dispatchEvent(new Event('pointerdown'));
    expect(grow).toBeNull();
  });

  it('lets go when the visitor moves on, and once the page has had the time to fill', () => {
    vi.useFakeTimers();
    shown(1200);
    expect(grow).not.toBeNull();
    events.next(new NavigationStart(3, '/carretera/n-634'));
    expect(grow).toBeNull();

    shown(800);
    vi.advanceTimersByTime(RETURN_HOLD_MS - 1);
    expect(grow).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(grow).toBeNull();
  });

  it('leaves a page opened by a link at its top, where the router put it', () => {
    shown(null);
    expect(grow).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();

    // The same link followed on a page come back to: the router goes to the top, and so it stays.
    shown(1200);
    shown(null);
    expect(grow).toBeNull();
  });
});

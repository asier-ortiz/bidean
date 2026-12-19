import { slimWhileStuck } from './stuck-strip';

describe('slimWhileStuck', () => {
  /** The observer the browser would call as the mark crosses the line the slot sticks at. */
  let crossed: () => void;
  let disconnected: boolean;

  beforeEach(() => {
    disconnected = false;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: () => void) {
          crossed = callback;
        }
        observe(): void {
          // Nothing to watch in a test: the test says when the mark has crossed.
        }
        disconnect(): void {
          disconnected = true;
        }
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  /** A slot that sticks 61 px down, 158 px tall whole and 110 slim, with its mark `markTop` down. */
  function strip(position: 'sticky' | 'static', markTop: () => number) {
    const mark = document.createElement('div');
    const slot = document.createElement('div');
    document.body.append(mark, slot);
    slot.style.position = position;
    slot.style.top = '61px';
    mark.getBoundingClientRect = () => ({ top: markTop() }) as DOMRect;
    Object.defineProperty(slot, 'offsetHeight', {
      get: () => (slot.classList.contains('stuck') ? 110 : 158),
    });
    return { mark, slot };
  }

  it('slims the slot once its mark has gone above the line, and gives the height back as margin', () => {
    let markTop = 400;
    const { mark, slot } = strip('sticky', () => markTop);
    const stop = slimWhileStuck(mark, slot);

    crossed();
    expect(slot.classList).not.toContain('stuck');

    markTop = 20;
    crossed();
    expect(slot.classList).toContain('stuck');
    expect(slot.style.marginBottom).toBe('calc(var(--strip-gap) + 48px)');

    // Back down the page, it is whole again.
    markTop = 300;
    crossed();
    expect(slot.classList).not.toContain('stuck');
    expect(slot.style.marginBottom).toBe('');

    stop();
    expect(disconnected).toBe(true);
  });

  it('leaves alone a slot that does not stick, as on a screen too short for it', () => {
    const { mark, slot } = strip('static', () => -500);
    const stop = slimWhileStuck(mark, slot);

    crossed();

    expect(slot.classList).not.toContain('stuck');
    stop();
  });

  it('puts the slot back as it was when it stops watching', () => {
    const { mark, slot } = strip('sticky', () => 0);
    const stop = slimWhileStuck(mark, slot);
    crossed();
    expect(slot.classList).toContain('stuck');

    stop();

    expect(slot.classList).not.toContain('stuck');
    expect(slot.style.marginBottom).toBe('');
  });
});

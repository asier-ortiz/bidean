import { TestBed } from '@angular/core/testing';
import { ToTop } from './to-top';

describe('ToTop', () => {
  let scrollTo: ReturnType<typeof vi.fn>;

  /** The button on a screen 800 px tall, on a page of so many screens. */
  async function open(screens = 5) {
    let top = 0;
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(800 * screens);
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => top);
    scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    TestBed.configureTestingModule({ imports: [ToTop] });
    const fixture = TestBed.createComponent(ToTop);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      host,
      button: host.querySelector('button')!,
      async scrolled(down: number) {
        top = down;
        window.dispatchEvent(new Event('scroll'));
        await fixture.whenStable();
      },
    };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('is offered once the page is a screen and a half down, and no sooner', async () => {
    const { host, button, scrolled } = await open();
    expect(button.getAttribute('aria-label')).toBe('Volver arriba');
    expect(host.classList.contains('shown')).toBe(false);

    await scrolled(1200);
    expect(host.classList.contains('shown')).toBe(false);
    await scrolled(1201);
    expect(host.classList.contains('shown')).toBe(true);

    // And taken away again near the top, where there is nothing to go back to.
    await scrolled(300);
    expect(host.classList.contains('shown')).toBe(false);
  });

  it('is not offered on a page it would show on only as the page ends', async () => {
    // Three screens: a screen and a half down is half a screen from the foot.
    const short = await open(3);
    await short.scrolled(1600);
    expect(short.host.classList.contains('shown')).toBe(false);

    // Three and a half: it stays for the whole of the last screen.
    TestBed.resetTestingModule();
    const long = await open(3.5);
    await long.scrolled(1201);
    expect(long.host.classList.contains('shown')).toBe(true);
  });

  it('sends the page to its top, and tells the shell so', async () => {
    const { fixture, button, scrolled } = await open();
    const went = vi.fn();
    fixture.componentInstance.went.subscribe(went);
    await scrolled(3000);

    button.click();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'smooth' });
    expect(went).toHaveBeenCalledTimes(1);
  });

  it('goes there at once for whoever has asked for less motion', async () => {
    const { button } = await open();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    button.click();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'auto' });
  });
});

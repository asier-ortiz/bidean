import { TestBed } from '@angular/core/testing';
import { narrowScreen } from './narrow';

describe('narrowScreen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('follows the screen as it turns', () => {
    let changed: ((event: { matches: boolean }) => void) | undefined;
    const query = {
      matches: true,
      addEventListener: (_: string, listener: typeof changed) => (changed = listener),
      removeEventListener: vi.fn(),
    };
    const asked: string[] = [];
    vi.stubGlobal('matchMedia', (media: string) => {
      asked.push(media);
      return query;
    });

    const narrow = TestBed.runInInjectionContext(() => narrowScreen());
    expect(asked).toEqual(['(max-width: 719px)']);
    expect(narrow()).toBe(true);

    changed!({ matches: false });
    expect(narrow()).toBe(false);
  });

  it('is wide where the screen cannot be asked', () => {
    vi.stubGlobal('matchMedia', undefined);

    expect(TestBed.runInInjectionContext(() => narrowScreen())()).toBe(false);
  });
});

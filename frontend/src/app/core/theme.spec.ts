import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  function onASystem(dark: boolean): Theme {
    vi.stubGlobal('matchMedia', () => ({
      matches: dark,
      addEventListener: () => undefined,
    }));
    return TestBed.inject(Theme);
  }

  it('changes what is on screen with every press, on a dark system', () => {
    const theme = onASystem(true);
    expect(theme.dark()).toBe(true);

    theme.next();
    expect(theme.dark()).toBe(false);
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('bidean.theme')).toBe('light');

    // Back to the system's own theme: the choice is forgotten.
    theme.next();
    expect(theme.dark()).toBe(true);
    expect(theme.choice()).toBe('system');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    expect(localStorage.getItem('bidean.theme')).toBeNull();
  });

  it('turns a light system dark at the first press, even with dark chosen before', () => {
    localStorage.setItem('bidean.theme', 'dark');
    const theme = onASystem(false);
    expect(theme.dark()).toBe(true);

    theme.next();
    expect(theme.dark()).toBe(false);
    expect(theme.choice()).toBe('system');
  });
});

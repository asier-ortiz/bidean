import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { buildLang, currentLang, localizedPath, pagePath } from './locale';

describe('localised paths', () => {
  afterEach(() => TestBed.inject(DOCUMENT).documentElement.removeAttribute('lang'));

  it('uses the source language outside a localised build', () => {
    expect(TestBed.runInInjectionContext(currentLang)).toBe('es');
    expect(buildLang()).toBe('es');
  });

  // On the server the three builds share one $localize global, so the page's own language wins.
  it("takes the language from the page, not from $localize's global", () => {
    TestBed.inject(DOCUMENT).documentElement.lang = 'eu';
    expect(TestBed.runInInjectionContext(currentLang)).toBe('eu');
  });

  it('names each page in its own language', () => {
    expect(pagePath('road', 'es', 'ap-68')).toBe('carretera/ap-68');
    expect(localizedPath('road', 'eu', 'ap-68')).toBe('/eu/errepidea/ap-68');
    expect(localizedPath('about', 'en')).toBe('/en/about');
    expect(localizedPath('home', 'eu')).toBe('/eu/');
  });
});

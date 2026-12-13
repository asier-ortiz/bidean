import { currentLang, localizedPath, pagePath } from './locale';

describe('localised paths', () => {
  it('uses the source language outside a localised build', () => {
    expect(currentLang()).toBe('es');
  });

  it('names each page in its own language', () => {
    expect(pagePath('road', 'es', 'ap-68')).toBe('carretera/ap-68');
    expect(localizedPath('road', 'eu', 'ap-68')).toBe('/eu/errepidea/ap-68');
    expect(localizedPath('about', 'en')).toBe('/en/about');
    expect(localizedPath('home', 'eu')).toBe('/eu/');
  });
});

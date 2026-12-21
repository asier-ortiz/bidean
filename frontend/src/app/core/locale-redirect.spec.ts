import { localizedAddress } from './locale-redirect';

describe('localizedAddress', () => {
  it('sends a page without a language to the same page in the one given', () => {
    expect(localizedAddress('/carretera/a-1', 'es')).toBe('/es/carretera/a-1');
    expect(localizedAddress('/admin', 'eu')).toBe('/eu/admin');
    expect(localizedAddress('/datos?road=A-8', 'es')).toBe('/es/datos?road=A-8');
  });

  it('names the page in that language, whichever language its address was in', () => {
    expect(localizedAddress('/carretera/a-1', 'eu')).toBe('/eu/errepidea/a-1');
    expect(localizedAddress('/road/gi-20', 'es')).toBe('/es/carretera/gi-20');
    expect(localizedAddress('/acerca', 'en')).toBe('/en/about');
    expect(localizedAddress('/datos?road=A-8', 'en')).toBe('/en/data?road=A-8');
  });

  it('leaves alone what already has a language, the home page and files', () => {
    expect(localizedAddress('/es/carretera/a-1', 'eu')).toBeNull();
    expect(localizedAddress('/eu', 'es')).toBeNull();
    expect(localizedAddress('/en?x=1', 'es')).toBeNull();
    expect(localizedAddress('/', 'es')).toBeNull();
    expect(localizedAddress('/favicon.ico', 'es')).toBeNull();
    expect(localizedAddress('/apple-touch-icon.png?v=2', 'es')).toBeNull();
  });

  it('keeps the visitor on the site', () => {
    expect(localizedAddress('//elsewhere.example/x', 'es')).toBe('/es//elsewhere.example/x');
  });

  it('does not take a word that starts like a language for one', () => {
    expect(localizedAddress('/eskola', 'es')).toBe('/es/eskola');
    expect(localizedAddress('/entrada', 'eu')).toBe('/eu/entrada');
  });
});

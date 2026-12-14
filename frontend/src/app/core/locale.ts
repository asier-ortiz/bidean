export type Lang = 'es' | 'eu' | 'en';

export const LANGS: readonly Lang[] = ['es', 'eu', 'en'];

/** Names of each language in itself, for the language menu. */
export const LANG_NAMES: Record<Lang, string> = { es: 'Castellano', eu: 'Euskara', en: 'English' };

/**
 * Language of this build. Each locale is a separate build, and the CLI replaces `$localize.locale`
 * with its code at build time; outside a localised build (unit tests, plain `ng serve`) it is the
 * source language.
 */
export function currentLang(): Lang {
  const locale = typeof $localize !== 'undefined' && $localize.locale;
  return LANGS.find((lang) => lang === locale) ?? 'es';
}

/** First path segment of each page, per language, so that URLs read naturally in each one. */
export const PAGE_SLUGS = {
  road: { es: 'carretera', eu: 'errepidea', en: 'road' },
  roads: { es: 'carreteras', eu: 'errepideak', en: 'roads' },
  about: { es: 'acerca', eu: 'honi-buruz', en: 'about' },
  trips: { es: 'trayectos', eu: 'ibilbideak', en: 'trips' },
  data: { es: 'datos', eu: 'datuak', en: 'data' },
  near: { es: 'cerca', eu: 'inguruan', en: 'near-me' },
} as const satisfies Record<string, Record<Lang, string>>;

export type Page = 'home' | keyof typeof PAGE_SLUGS;

/** Path of a page relative to the language's base href, e.g. `carretera/ap-68`. */
export function pagePath(page: Page, lang: Lang, param?: string): string {
  if (page === 'home') {
    return '';
  }
  return param ? `${PAGE_SLUGS[page][lang]}/${param}` : PAGE_SLUGS[page][lang];
}

/** Absolute path of a page in any language, e.g. `/eu/errepidea/ap-68`. */
export function localizedPath(page: Page, lang: Lang, param?: string): string {
  return `/${lang}/${pagePath(page, lang, param)}`;
}

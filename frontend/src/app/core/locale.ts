import { DOCUMENT, inject } from '@angular/core';

export type Lang = 'es' | 'eu' | 'en';

export const LANGS: readonly Lang[] = ['es', 'eu', 'en'];

/** Names of each language in itself, for the language menu. */
export const LANG_NAMES: Record<Lang, string> = { es: 'Castellano', eu: 'Euskara', en: 'English' };

/**
 * Language of the page being rendered, from `<html lang>`: each locale is a separate build with its
 * own index.html, so the document always tells. `$localize.locale` cannot be read here, because on
 * the server the three builds run in one process and share that global, which holds whichever build
 * loaded last. Outside a localised build (unit tests, plain `ng serve`) it is the source language.
 * Call it in an injection context.
 */
export function currentLang(): Lang {
  return asLang(inject(DOCUMENT).documentElement.lang);
}

/**
 * Language of the build whose modules are loading, for module-level code such as the routes: its
 * polyfills set `$localize.locale` just before its modules run. During a request, use currentLang().
 */
export function buildLang(): Lang {
  return asLang(typeof $localize !== 'undefined' ? $localize.locale : undefined);
}

function asLang(code: string | undefined): Lang {
  return LANGS.find((lang) => lang === code) ?? 'es';
}

/** First path segment of each page, per language, so that URLs read naturally in each one. */
export const PAGE_SLUGS = {
  road: { es: 'carretera', eu: 'errepidea', en: 'road' },
  roads: { es: 'carreteras', eu: 'errepideak', en: 'roads' },
  town: { es: 'localidad', eu: 'herria', en: 'town' },
  province: { es: 'provincia', eu: 'lurraldea', en: 'province' },
  about: { es: 'acerca', eu: 'honi-buruz', en: 'about' },
  accessibility: { es: 'accesibilidad', eu: 'irisgarritasuna', en: 'accessibility' },
  data: { es: 'datos', eu: 'datuak', en: 'data' },
  near: { es: 'cerca', eu: 'inguruan', en: 'near-me' },
  trip: { es: 'trayecto', eu: 'ibilbidea', en: 'trip' },
  passes: { es: 'puertos', eu: 'mendateak', en: 'mountain-passes' },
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

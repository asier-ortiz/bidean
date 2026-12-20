import { LANGS, Lang, PAGE_SLUGS } from './locale';

/**
 * Where to send an address that names no language, such as a shared /carretera/a-1 or a typed
 * /admin: the same page in the language given, with its query. A page's name is put in that
 * language too, whichever it came in (/carretera/a-1 for a Basque browser is /eu/errepidea/a-1).
 * Null when the address already has a language, is the home page (which Angular's engine redirects
 * itself), or names a file, which is left to answer 404.
 */
export function localizedAddress(url: string, lang: Lang): string | null {
  const queryAt = url.indexOf('?');
  const path = queryAt < 0 ? url : url.slice(0, queryAt);
  const query = queryAt < 0 ? '' : url.slice(queryAt);
  const segments = path.split('/');
  const first = segments[1] ?? '';
  if (path === '/' || (LANGS as readonly string[]).includes(first) || /\.[^/]*$/.test(path)) {
    return null;
  }
  const page = Object.values(PAGE_SLUGS).find((slugs) =>
    (Object.values(slugs) as string[]).includes(first),
  );
  if (page) {
    segments[1] = page[lang];
  }
  // The path is appended to the prefix, never used on its own: //elsewhere.example stays here.
  return `/${lang}${segments.join('/')}${query}`;
}

import { LANGS, Page, localizedPath } from './locale';

/** The pages worth finding, besides each road's: the admin area and the 404 are left out. */
const PAGES: readonly Exclude<Page, 'road'>[] = ['home', 'roads', 'near', 'data', 'about'];

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * The sitemap search engines read to find every page, in every language: the main pages and one per
 * road, each road's page being what someone searching "AP-68 hoy" should land on.
 */
export function sitemapXml(origin: string, roadSlugs: readonly string[]): string {
  const paths = LANGS.flatMap((lang) => [
    ...PAGES.map((page) => localizedPath(page, lang)),
    ...roadSlugs.map((slug) => localizedPath('road', lang, slug)),
  ]);
  const urls = paths.map((path) => `  <url><loc>${escapeXml(origin + path)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/** Everything may be crawled but the API and the admin area; the sitemap says where the pages are. */
export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Disallow: /api/',
    ...LANGS.map((lang) => `Disallow: /${lang}/admin`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

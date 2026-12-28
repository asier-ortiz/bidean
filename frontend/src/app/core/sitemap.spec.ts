import { robotsTxt, sitemapXml } from './sitemap';

describe('sitemap', () => {
  it("lists the main pages and every road's, in every language", () => {
    const xml = sitemapXml('https://bidean.eus', ['ap-68', 'bi-631']);

    expect(xml).toContain('<loc>https://bidean.eus/es/</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/datuak</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/en/near-me</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/es/carretera/ap-68</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/errepidea/bi-631</loc>');
    expect(xml).not.toContain('admin');
    expect(xml).toContain('<loc>https://bidean.eus/es/puertos</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/es/provincia/araba-alava</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/lurraldea/gipuzkoa</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/irisgarritasuna</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/es/trayecto</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/ibilbidea</loc>');
    // Eight pages, three provinces and two roads, in three languages.
    expect(xml.match(/<url>/g)).toHaveLength(39);
  });

  it("lists every town's page too, under each language's own word for it", () => {
    const xml = sitemapXml('https://bidean.eus', ['ap-68'], ['bilbao', 'donostia-san-sebastian']);

    expect(xml).toContain('<loc>https://bidean.eus/es/localidad/bilbao</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/eu/herria/donostia-san-sebastian</loc>');
    expect(xml).toContain('<loc>https://bidean.eus/en/town/bilbao</loc>');
    // Eight pages, three provinces, a road and two towns, in three languages.
    expect(xml.match(/<url>/g)).toHaveLength(42);
  });

  it('keeps crawlers out of the API and the admin area, and points them to the sitemap', () => {
    const robots = robotsTxt('https://bidean.eus');

    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Disallow: /eu/admin');
    expect(robots).toContain('Sitemap: https://bidean.eus/sitemap.xml');
  });
});

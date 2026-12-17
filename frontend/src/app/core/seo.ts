import { DOCUMENT, Injectable, REQUEST, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LANGS, Lang, Page, currentLang, localizedPath } from './locale';

export interface PageMeta {
  title: string;
  description: string;
  page: Page;
  param?: string;
}

/**
 * Title, description, canonical URL and the links to the same page in the other languages, and the
 * picture a link shows when it is shared. Pages are rendered on the server, so search engines and
 * messaging apps see all of it without running the app.
 */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly lang = currentLang();

  update(page: PageMeta): void {
    const title = page.page === 'home' ? page.title : `${page.title} · Bidean`;
    this.title.setTitle(title);
    this.meta.removeTag('name="robots"');
    this.meta.updateTag({ name: 'description', content: page.description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: page.description });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: OG_LOCALES[this.lang] });
    this.meta.updateTag({ property: 'og:site_name', content: 'Bidean' });
    // One picture for every page (public/og-image.png, copied into each language's build): the
    // brand and the home page's line, in the three languages.
    this.meta.updateTag({ property: 'og:image', content: this.url(`/${this.lang}/og-image.png`) });
    this.meta.updateTag({ property: 'og:image:width', content: '1200' });
    this.meta.updateTag({ property: 'og:image:height', content: '630' });
    this.meta.updateTag({ property: 'og:image:alt', content: OG_IMAGE_ALT });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });

    const canonical = this.url(localizedPath(page.page, this.lang, page.param));
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.link('canonical', canonical);
    for (const lang of LANGS) {
      this.link('alternate', this.url(localizedPath(page.page, lang, page.param)), lang);
    }
    this.link('alternate', this.url(localizedPath(page.page, 'es', page.param)), 'x-default');
  }

  /** Pages that do not exist are not indexed and have no canonical URL or alternates. */
  notFound(title: string): void {
    this.title.setTitle(`${title} · Bidean`);
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    this.document.head
      .querySelectorAll('link[rel="canonical"], link[rel="alternate"]')
      .forEach((link) => link.remove());
  }

  private url(path: string): string {
    const origin = this.request ? new URL(this.request.url).origin : this.document.location.origin;
    return origin + path;
  }

  private link(rel: string, href: string, hreflang?: string): void {
    const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`;
    let link = this.document.head.querySelector<HTMLLinkElement>(selector);
    if (!link) {
      link = this.document.createElement('link');
      link.rel = rel;
      if (hreflang) {
        link.hreflang = hreflang;
      }
      this.document.head.appendChild(link);
    }
    link.href = href;
  }
}

const OG_LOCALES: Record<Lang, string> = { es: 'es_ES', eu: 'eu_ES', en: 'en_GB' };

const OG_IMAGE_ALT = $localize`:@@seo.imageAlt:Bidean: las carreteras vascas, ahora.`;

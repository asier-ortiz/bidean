import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { provideApiConfiguration } from './api/api-configuration';
import { App } from './app';
import { LiveUpdates } from './core/live';

/** The live notices load the incidents, to know which are on the roads the visitor follows. */
function flushIncidents(http: HttpTestingController): void {
  http
    .expectOne('/api/v1/incidents/active?includeUpcoming=true')
    .flush({ type: 'FeatureCollection', features: [] });
}

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
  });

  it('credits the data sources and says how fresh they are', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: new Date().toISOString(),
        publishedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        lastFailureAt: null,
        consecutiveFailures: 0,
        stale: false,
      },
    ]);
    TestBed.inject(LiveUpdates).status.set('live');
    await fixture.whenStable();
    const footer = (fixture.nativeElement as HTMLElement).querySelector('footer')!;

    expect(footer.textContent).toContain('Open Data Euskadi');
    expect(footer.textContent).toContain('Tráfico actualizado hace 5 min');
    // Published minutes ago: live, as the badge says.
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.live')!;
    expect(badge.getAttribute('data-status')).toBe('live');
    expect(badge.textContent).toContain('En directo');
  });

  it('warns when the traffic feed has gone quiet', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: null,
        publishedAt: null,
        lastFailureAt: null,
        consecutiveFailures: 3,
        stale: true,
      },
    ]);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.stale')?.textContent).toContain(
      'no responde',
    );
  });

  it('greys the live badge while the official source publishes nothing new', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    // Connected to Bidean, but the source has said nothing for hours: not live, and said so.
    TestBed.inject(LiveUpdates).status.set('live');
    http.expectOne('/api/v1/meta/freshness').flush([
      {
        feed: 'DATEX_SITUATIONS',
        lastSuccessAt: new Date().toISOString(),
        publishedAt: new Date(Date.now() - 23 * 3600_000).toISOString(),
        lastFailureAt: null,
        consecutiveFailures: 0,
        stale: true,
        silent: true,
      },
    ]);
    await fixture.whenStable();
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.live')!;

    expect(badge.getAttribute('data-status')).toBe('stale');
    expect(badge.getAttribute('title')).toBe('Sin datos nuevos de la fuente oficial');
    expect(badge.textContent).not.toContain('En directo');
  });
});

@Component({ template: '<h1>Las carreteras vascas, ahora.</h1><a href="/otra">Otra</a>' })
class FirstPage {}

@Component({ template: '<p>Antes del título</p><h1>Otra página</h1>' })
class OtherPage {}

/** Its heading comes with its data, as a town's does with the town's name. */
@Component({ template: '<p>Cargando…</p>' })
class LatePage {}

describe('App, for a keyboard and a screen reader', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: FirstPage },
          { path: 'otra', component: OtherPage },
          { path: 'tarde', component: LatePage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
  });

  async function open(url: string) {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    // What the shell asks for as it starts, answered so that it settles.
    const http = TestBed.inject(HttpTestingController);
    flushIncidents(http);
    http.expectOne('/api/v1/meta/freshness').flush([]);
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    return { fixture, router, page, main: page.querySelector('main')! };
  }

  it("leads from the top of a page to that page's own content, not to the home page's", async () => {
    const { fixture, page, main } = await open('/otra?p=2025');
    const skip = page.querySelector<HTMLAnchorElement>('.skip-link')!;

    // Written in full: "#main" alone is read against the language's base address, the home page's.
    expect(skip.getAttribute('href')).toBe('/otra?p=2025#main');

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    skip.dispatchEvent(click);
    await fixture.whenStable();

    // The keyboard is in the content, and the address is left as it was.
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main);
  });

  it('sends the focus to the heading of a page reached from another one', async () => {
    const { fixture, router, page } = await open('/');
    // Arriving, the browser starts at the top by itself: nothing is moved.
    expect(document.activeElement).toBe(document.body);

    await router.navigateByUrl('/otra');
    await fixture.whenStable();

    const heading = page.querySelector('h1')!;
    expect(heading.textContent).toBe('Otra página');
    expect(document.activeElement).toBe(heading);
    // It can hold the focus without becoming a stop for the Tab key.
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('says that the keyboard is how the visitor gets about from the Tab key to the next finger or mouse', async () => {
    await open('/');
    // What the styles go by, to ring the heading that takes the focus for the Tab key alone.
    const byKeyboard = () => document.documentElement.hasAttribute('data-keyboard');
    expect(byKeyboard()).toBe(false);

    // The Enter of a phone's keyboard, on a road it has searched for, is typing: not this.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(byKeyboard()).toBe(false);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(byKeyboard()).toBe(true);
    // And still is as a link is followed with Enter.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(byKeyboard()).toBe(true);

    document.dispatchEvent(new Event('pointerdown'));
    expect(byKeyboard()).toBe(false);
  });

  it('leaves the focus where it is while only the query changes, as a filter does', async () => {
    const { fixture, router, page } = await open('/otra');
    const theme = page.querySelector<HTMLButtonElement>('nav button:last-of-type')!;
    theme.focus();

    await router.navigateByUrl('/otra?p=2025');
    await fixture.whenStable();
    await router.navigateByUrl('/otra?p=2025#incident-1');
    await fixture.whenStable();

    expect(document.activeElement).toBe(theme);
  });

  it('hands the focus to a heading that comes after its page, unless the visitor has moved on', async () => {
    const { fixture, router, main } = await open('/');
    await router.navigateByUrl('/tarde');
    await fixture.whenStable();
    // No heading yet: the content holds the focus meanwhile.
    expect(document.activeElement).toBe(main);

    const late = main.querySelector('ng-component')!;
    late.innerHTML = '<h1>Tráfico en Orozko</h1>';
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(main.querySelector('h1'));

    // Somewhere else by the time the heading comes: left there.
    await router.navigateByUrl('/');
    await router.navigateByUrl('/tarde');
    await fixture.whenStable();
    const theme = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'nav button:last-of-type',
    )!;
    theme.focus();
    main.querySelector('ng-component')!.innerHTML = '<h1>Tráfico en Zuia</h1>';
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(theme);
  });

  it('leads from the foot of every page to the pages about the site', async () => {
    const { page } = await open('/');
    const links = [...page.querySelectorAll('footer a')].map((link) => [
      link.textContent?.trim(),
      link.getAttribute('href'),
    ]);

    expect(links).toEqual([
      ['Acerca de Bidean: fuentes y privacidad', '/acerca'],
      ['Accesibilidad', '/accesibilidad'],
    ]);
  });
});

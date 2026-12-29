import { ApplicationRef, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/api-configuration';
import { FeedFreshness } from '../api/models';
import { Freshness } from './freshness';
import { SourceWarning } from './source-warning';

const MINUTE = 60_000;

/** The live feed read two minutes ago, with a publication of six: all is well, unless told otherwise. */
function datex(changes: Partial<FeedFreshness> = {}): FeedFreshness {
  return {
    feed: 'DATEX_SITUATIONS',
    lastSuccessAt: ago(2),
    publishedAt: ago(6),
    lastFailureAt: null,
    consecutiveFailures: 0,
    stale: false,
    silent: false,
    ...changes,
  };
}

function ago(minutes: number): string {
  return new Date(Date.now() - minutes * MINUTE).toISOString();
}

async function textOf(component: Type<unknown>, feed: FeedFreshness): Promise<string> {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
  });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne('/api/v1/meta/freshness').flush([feed]);
  await fixture.whenStable();
  return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('SourceWarning', () => {
  it('says nothing while the live traffic is up to date', async () => {
    expect(await textOf(SourceWarning, datex())).toBe('');
  });

  it('warns when the publisher has published nothing for hours, in whole hours', async () => {
    // As on 21 Dec 2026, when the feed answered all evening with the publication of 13:48.
    const silent = datex({ publishedAt: ago(7 * 60 + 12), stale: true, silent: true });

    // How old the data is, which is all a phone shows until asked, and the whole of it.
    expect(await textOf(SourceWarning, silent)).toBe(
      'Los datos de tráfico son de hace 7 h. La fuente oficial lleva 7 h sin publicar datos de' +
        ' tráfico nuevos: puede que falten incidencias recientes y que sigan apareciendo otras ya' +
        ' resueltas.',
    );
  });

  it('warns when Bidean cannot read the feed, since its last read', async () => {
    const unread = datex({ lastSuccessAt: ago(43), publishedAt: ago(48), stale: true });

    expect(await textOf(SourceWarning, unread)).toBe(
      'Los datos de tráfico son de hace 40 min. Bidean lleva 40 min sin poder leer la fuente' +
        ' oficial de tráfico: puede que falten incidencias recientes y que sigan apareciendo otras' +
        ' ya resueltas.',
    );
  });

  it('says the whole of it when asked what the age of the data means', async () => {
    await textOf(SourceWarning, datex({ publishedAt: ago(90), stale: true, silent: true }));

    const section = document.querySelector('[role="status"] section');
    const ask = section?.querySelector('button');
    expect(ask?.getAttribute('aria-label')).toBe('Qué significa');
    expect(ask?.getAttribute('aria-controls')).toBe(section?.querySelector('.full')?.id);
    expect(ask?.getAttribute('aria-expanded')).toBe('false');
    expect(section?.classList.contains('open')).toBe(false);

    ask?.click();
    await Promise.resolve();
    TestBed.inject(ApplicationRef).tick();
    expect(ask?.getAttribute('aria-expanded')).toBe('true');
    expect(section?.classList.contains('open')).toBe(true);
  });

  it('is a landmark of its own while it warns', async () => {
    await textOf(SourceWarning, datex({ publishedAt: ago(90), stale: true, silent: true }));

    const section = document.querySelector('[role="status"] section');
    expect(section?.getAttribute('aria-label')).toBe('Advertencia sobre los datos de tráfico');
  });
});

describe('Freshness', () => {
  it('says how old the live traffic is', async () => {
    expect(await textOf(Freshness, datex())).toBe('Tráfico actualizado hace 6 min');
  });

  it('says that the publisher has published nothing since', async () => {
    const silent = datex({ publishedAt: ago(7 * 60), stale: true, silent: true });

    expect(await textOf(Freshness, silent)).toBe(
      'Tráfico actualizado hace 7 h: la fuente oficial no publica nada nuevo.',
    );
  });

  it('says that the source does not answer when Bidean cannot read it', async () => {
    const unread = datex({ lastSuccessAt: ago(43), stale: true });

    expect(await textOf(Freshness, unread)).toBe(
      'La fuente de tráfico no responde: los datos pueden estar desactualizados.',
    );
  });
});

import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { LANGS, Lang } from './app/core/locale';
import { localizedAddress } from './app/core/locale-redirect';
import { PageLimit, countedClient } from './app/core/page-limit';
import { backendUrl } from './app/core/server-api';
import { robotsTxt, sitemapXml } from './app/core/sitemap';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Accepted Host headers come from angular.json (`security.allowedHosts`) plus the NG_ALLOWED_HOSTS
// environment variable in production. The engine also redirects `/` to /es, /eu or /en after the
// browser's Accept-Language header. Behind a reverse proxy (TRUST_PROXY=true), the public scheme and
// host come from X-Forwarded-Proto and X-Forwarded-Host, so canonical URLs are the public ones.
const angularApp = new AngularNodeAppEngine({
  trustProxyHeaders:
    process.env['TRUST_PROXY'] === 'true' ? ['x-forwarded-proto', 'x-forwarded-host'] : false,
});

/**
 * Scripts only from this origin, plus the inline scripts Angular writes while rendering, which carry
 * a nonce new for every page. Styles may be inline (Angular's component styles and the style
 * attributes it renders); the map's tiles, fonts and styles come from OpenFreeMap, its aerial photo
 * from geoEuskadi and the satellite picture under it from the Instituto Geográfico Nacional, and
 * MapLibre's worker starts from a blob URL.
 */
function contentSecurityPolicy(nonce: string): string {
  const maps = 'https://tiles.openfreemap.org https://www.geo.euskadi.eus https://www.ign.es';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${maps}`,
    `connect-src 'self' ${maps}`,
    "worker-src 'self' blob:",
    "font-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
}

/**
 * The visitor's address. Behind a reverse proxy (TRUST_PROXY=true) it is the last one written in
 * X-Forwarded-For, the proxy's own addition: anything before it came with the request and proves
 * nothing.
 */
function visitorAddress(req: express.Request): string | undefined {
  const forwarded =
    process.env['TRUST_PROXY'] === 'true' ? req.get('x-forwarded-for')?.split(',').at(-1) : null;
  return forwarded?.trim() || req.socket.remoteAddress;
}

/**
 * With API_URL set, /api is passed through to the backend, so the pages and the API share one origin
 * without a reverse proxy in front (local runs of the production build, single-container setups).
 * Responses are streamed, which keeps the live stream (server-sent events) working.
 */
const apiUrl = process.env['API_URL']?.replace(/\/$/, '');
if (apiUrl) {
  const hopByHop = new Set([
    'connection',
    'keep-alive',
    'transfer-encoding',
    'host',
    'content-length',
  ]);
  app.use('/api', async (req, res, next) => {
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (!hopByHop.has(name) && typeof value === 'string') {
          headers.set(name, value);
        }
      }
      headers.set('x-forwarded-host', req.headers.host ?? '');
      headers.set('x-forwarded-proto', req.protocol);
      // Who asks, for the API's own limit per address: never what the request itself claims.
      headers.set('x-forwarded-for', visitorAddress(req) ?? '');
      const upstream = await fetch(apiUrl + req.originalUrl, {
        method: req.method,
        headers,
        body:
          req.method === 'GET' || req.method === 'HEAD'
            ? undefined
            : (Readable.toWeb(req) as BodyInit),
        // @ts-expect-error: Node's fetch needs this to stream a request body.
        duplex: 'half',
        redirect: 'manual',
        signal: controller.signal,
      });
      res.status(upstream.status);
      upstream.headers.forEach((value, name) => {
        // fetch has already decompressed the body.
        if (!hopByHop.has(name) && name !== 'content-encoding' && name !== 'set-cookie') {
          res.setHeader(name, value);
        }
      });
      const cookies = upstream.headers.getSetCookie();
      if (cookies.length > 0) {
        res.setHeader('set-cookie', cookies);
      }
      res.flushHeaders();
      if (upstream.body) {
        Readable.fromWeb(upstream.body as never).pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        next(error);
      }
    }
  });
}

/**
 * The public origin of a request, from the forwarded headers behind a reverse proxy. Only hosts the
 * site answers to (NG_ALLOWED_HOSTS) are trusted, so that a forged Host cannot write its own address
 * into the sitemap.
 */
function publicOrigin(req: express.Request): string | null {
  const trust = process.env['TRUST_PROXY'] === 'true';
  const host = (trust && req.get('x-forwarded-host')) || req.get('host') || '';
  const proto = (trust && req.get('x-forwarded-proto')) || req.protocol;
  const allowed = (process.env['NG_ALLOWED_HOSTS'] ?? 'localhost').split(',').map((h) => h.trim());
  const name = host.replace(/:\d+$/, '');
  return allowed.includes(name) ? `${proto}://${host}` : null;
}

/**
 * The roads and the towns, read once an hour: a sitemap need not be fresher. They are read from the
 * backend itself, as the pages are while they are rendered, and never from the address a request
 * gives: only its host's name is checked against the ones the site answers to, and its port would be
 * the caller's to choose.
 */
const sitemapSlugs = new Map<string, { at: number; slugs: Promise<string[]> }>();
function slugsOf(what: 'roads' | 'towns'): Promise<string[]> {
  const kept = sitemapSlugs.get(what);
  if (kept && Date.now() - kept.at <= 3_600_000) {
    return kept.slugs;
  }
  const slugs = fetch(`${backendUrl(process.env['API_URL'])}/api/v1/${what}`)
    .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
    .then((entries: { slug: string }[]) => entries.map((entry) => entry.slug));
  sitemapSlugs.set(what, { at: Date.now(), slugs });
  // A failed read is not kept: the next request tries again.
  slugs.catch(() => sitemapSlugs.delete(what));
  return slugs;
}

app.get('/sitemap.xml', async (req, res, next) => {
  const origin = publicOrigin(req);
  if (!origin) {
    res.status(400).end();
    return;
  }
  try {
    res
      .type('application/xml')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send(sitemapXml(origin, await slugsOf('roads'), await slugsOf('towns')));
  } catch (error) {
    next(error);
  }
});

app.get('/robots.txt', (req, res) => {
  const origin = publicOrigin(req);
  if (!origin) {
    res.status(400).end();
    return;
  }
  res
    .type('text/plain')
    .setHeader('Cache-Control', 'public, max-age=86400')
    .send(robotsTxt(origin));
});

// For the container's health check, which calls 127.0.0.1: a host Angular's engine rightly refuses.
app.get('/healthz', (_req, res) => {
  res.type('text/plain').send('ok');
});

/** Built files with a content hash in their name never change, so browsers may keep them for a year. */
const HASHED = /-[A-Za-z0-9_]{8,}\.(js|css|woff2?|png|svg)$/;

// Static files of every locale. The rest (the service worker and its manifest, the web manifest,
// icons) must be revalidated, or an update would never reach an installed app.
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, path) => {
      res.setHeader(
        'Cache-Control',
        HASHED.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  }),
);

// An address without a language (a shared /carretera/a-1, a typed /admin) goes to the same page in
// the browser's language, as `/` does, instead of ending at a bare 404. Production only: the
// development server serves one language without a prefix.
if (process.env['NODE_ENV'] === 'production') {
  app.use((req, res, next) => {
    const target =
      req.method === 'GET' || req.method === 'HEAD'
        ? localizedAddress(req.originalUrl, (req.acceptsLanguages(...LANGS) || 'es') as Lang)
        : null;
    if (target === null) {
      next();
      return;
    }
    res.setHeader('Vary', 'Accept-Language');
    res.redirect(302, target);
  });
}

// What one address may have rendered in a minute (PAGES_PER_MINUTE). Only pages count: the files
// above cost next to nothing to serve.
const pageLimit = new PageLimit(Number(process.env['PAGES_PER_MINUTE']) || 120);
app.use((req, res, next) => {
  const client = countedClient(visitorAddress(req));
  const wait = client === null ? 0 : pageLimit.take(client);
  if (wait === 0) {
    next();
    return;
  }
  res
    .status(429)
    .setHeader('Retry-After', String(wait))
    .type('text/plain')
    .send('Demasiadas peticiones · Eskaera gehiegi · Too many requests\n');
});

// Everything else is rendered by Angular on the server.
app.use((req, res, next) => {
  const nonce = randomBytes(16).toString('base64');
  angularApp
    .handle(req, { nonce })
    .then(async (response) => {
      if (!response) {
        return next();
      }
      // Production only: in development the policy would block the dev server's live reload.
      if (
        process.env['NODE_ENV'] !== 'production' ||
        !response.headers.get('content-type')?.startsWith('text/html')
      ) {
        return writeResponseToNodeResponse(response, res);
      }
      // The event replay contract is written into the page template at build time, where no nonce
      // exists yet; it is the one inline script Angular does not stamp itself.
      const html = (await response.text()).replace(
        '<script type="text/javascript" id="ng-event-dispatch-contract">',
        `<script type="text/javascript" id="ng-event-dispatch-contract" nonce="${nonce}">`,
      );
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', contentSecurityPolicy(nonce));
      headers.delete('content-length');
      return writeResponseToNodeResponse(
        new Response(html, { status: response.status, headers }),
        res,
      );
    })
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/** Request handler used by the Angular CLI dev server and during the build. */
export const reqHandler = createNodeRequestHandler(app);

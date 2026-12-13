import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Accepted Host headers come from angular.json (`security.allowedHosts`) plus the NG_ALLOWED_HOSTS
// environment variable in production. The engine also redirects `/` to /es, /eu or /en after the
// browser's Accept-Language header.
const angularApp = new AngularNodeAppEngine();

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

// Everything else is rendered by Angular on the server.
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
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

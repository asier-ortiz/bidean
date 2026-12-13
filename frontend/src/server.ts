import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Accepted Host headers come from angular.json (`security.allowedHosts`) plus the NG_ALLOWED_HOSTS
// environment variable in production. The engine also redirects `/` to /es, /eu or /en after the
// browser's Accept-Language header.
const angularApp = new AngularNodeAppEngine();

// Hashed static assets of every locale, cached for a year.
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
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

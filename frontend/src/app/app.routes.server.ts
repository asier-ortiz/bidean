import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Every page shows live data, so it is rendered on the server per request (fresh HTML for search
 * engines and the first paint) instead of being prerendered at build time.
 */
export const serverRoutes: ServerRoute[] = [
  {
    // Behind a session cookie the server-side render never has: rendered in the browser only.
    path: 'admin',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];

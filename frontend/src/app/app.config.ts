import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideHttpClient, withFetch } from '@angular/common/http';
import {
  provideClientHydration,
  withEventReplay,
  withHttpTransferCacheOptions,
  withI18nSupport,
} from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideApiConfiguration } from './api/api-configuration';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    provideHttpClient(withFetch()),
    // The API is served from the same origin as the pages.
    provideApiConfiguration(''),
    // i18n support: without it Angular skips hydrating every component with translated text.
    //
    // What the server fetched to draw a page goes to the browser inside the page, which starts from
    // it instead of asking for it all again. The API marks its answers as not to be stored, as live
    // data should be, and Angular leaves such answers out unless told otherwise: every page then
    // went back to "loading" as the browser took over, and asked the API a second time for what
    // the visitor was already reading. A page holds these answers for as long as it holds what the
    // server drew from them, no longer, and all of them are public: the admin area is never drawn
    // on the server (app.routes.server.ts), and requests with credentials are still left out.
    provideClientHydration(
      withEventReplay(),
      withI18nSupport(),
      withHttpTransferCacheOptions({ includeNonCacheableRequests: true }),
    ),
    // The installable app and Web Push. Live data is never served from its cache: out-of-date traffic
    // is worse than none, so offline the shell opens and says it cannot reach the data.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};

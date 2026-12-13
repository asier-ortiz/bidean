import {
  ApplicationConfig,
  CSP_NONCE,
  REQUEST_CONTEXT,
  inject,
  mergeApplicationConfig,
} from '@angular/core';
import { FetchBackend, HttpBackend } from '@angular/common/http';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { ApiOriginBackend } from './core/server-api';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // The per-request nonce server.ts puts in the Content-Security-Policy, for the inline scripts
    // Angular writes while rendering (event replay).
    {
      provide: CSP_NONCE,
      useFactory: () =>
        (inject(REQUEST_CONTEXT, { optional: true }) as { nonce?: string } | null)?.nonce ?? null,
    },
    // API calls made while rendering go to the backend directly; see ApiOriginBackend.
    {
      provide: HttpBackend,
      useFactory: () =>
        new ApiOriginBackend(
          inject(FetchBackend),
          (process.env['API_URL'] ?? 'http://localhost:8081').replace(/\/$/, ''),
        ),
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);

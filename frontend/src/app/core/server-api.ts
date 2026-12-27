import { HttpBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';

/**
 * Where the server finds the API: the backend that `API_URL` names, as the stack does, or the one a
 * developer runs beside it. It is the only address the server itself asks, for the pages it renders
 * and for the sitemap: never one that came with a request, whose Host header may name any port.
 */
export function backendUrl(apiUrl: string | undefined): string {
  return (apiUrl ?? 'http://localhost:8081').replace(/\/$/, '');
}

/**
 * During server rendering, API calls go straight to the backend (`backendUrl` above, given in
 * app.config.server.ts) instead of back through the public origin. Rewriting happens in the HTTP backend, after the
 * transfer cache has keyed the request by its relative URL, so the browser finds the response the
 * server already fetched and does not ask again.
 */
export class ApiOriginBackend implements HttpBackend {
  constructor(
    private readonly delegate: HttpBackend,
    private readonly apiOrigin: string,
  ) {}

  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const url = new URL(request.url, 'http://placeholder');
    if (!url.pathname.startsWith('/api/')) {
      return this.delegate.handle(request);
    }
    return this.delegate.handle(request.clone({ url: this.apiOrigin + url.pathname + url.search }));
  }
}

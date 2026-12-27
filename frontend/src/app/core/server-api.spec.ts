import { HttpBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { ApiOriginBackend, backendUrl } from './server-api';

describe('backendUrl', () => {
  it('is the backend the server was told of, without the slash it may end in', () => {
    expect(backendUrl('http://backend:8081')).toBe('http://backend:8081');
    expect(backendUrl('http://backend:8081/')).toBe('http://backend:8081');
  });

  it('is the backend a developer runs beside it when none is named', () => {
    expect(backendUrl(undefined)).toBe('http://localhost:8081');
  });
});

describe('ApiOriginBackend', () => {
  const seen: string[] = [];
  const delegate: HttpBackend = {
    handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
      seen.push(request.urlWithParams);
      return of();
    },
  };
  const backend = new ApiOriginBackend(delegate, 'http://backend:8081');

  beforeEach(() => (seen.length = 0));

  it('sends API calls straight to the backend, keeping their parameters', () => {
    backend.handle(new HttpRequest('GET', '/api/v1/roads/AP-68')).subscribe();
    backend
      .handle(
        new HttpRequest('GET', 'http://localhost:4000/api/v1/incidents/active', null, {
          params: undefined,
        }).clone({ setParams: { road: 'AP-68' } }),
      )
      .subscribe();

    expect(seen).toEqual([
      'http://backend:8081/api/v1/roads/AP-68',
      'http://backend:8081/api/v1/incidents/active?road=AP-68',
    ]);
  });

  it('leaves other requests alone', () => {
    backend
      .handle(new HttpRequest('GET', 'https://tiles.openfreemap.org/styles/positron'))
      .subscribe();

    expect(seen).toEqual(['https://tiles.openfreemap.org/styles/positron']);
  });
});

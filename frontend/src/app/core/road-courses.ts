import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { Api } from '../api/api';
import { traces } from '../api/fn/roads/traces';
import { MultiLineStringGeometry } from '../api/models';

/** A road and where it runs; null while nothing says where. */
export interface RoadCourse {
  road: string;
  course: MultiLineStringGeometry | null;
}

/**
 * Where roads run, for a map to draw a few of them: those the visitor follows. One request brings the
 * lines of all those not known yet, lighter than a road's own page draws it, and each is kept while
 * the visit lasts, since a road does not move: following another one fetches that one alone. Should
 * the request fail, its roads are drawn nowhere and asked for again next time.
 */
@Injectable({ providedIn: 'root' })
export class RoadCourses {
  private readonly api = inject(Api);
  /** By road; null for one the server knows nothing to draw of. */
  private readonly known = new Map<string, MultiLineStringGeometry | null>();

  /** The courses of these roads, in their order. */
  of(codes: readonly string[]): Observable<RoadCourse[]> {
    const all = () => codes.map((road) => ({ road, course: this.known.get(road) ?? null }));
    const missing = codes.filter((road) => !this.known.has(road));
    if (missing.length === 0) {
      return of(all());
    }
    return this.api.invoke(traces, { roads: missing }).pipe(
      map((found) => {
        for (const road of missing) {
          this.known.set(road, null);
        }
        for (const { code, trace } of found) {
          this.known.set(code, trace);
        }
        return all();
      }),
      catchError(() => of(all())),
    );
  }
}

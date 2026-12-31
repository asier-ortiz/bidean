import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { Api } from '../api/api';
import { traces } from '../api/fn/roads/traces';
import { MultiLineStringGeometry } from '../api/models';

/** What a map is asked to draw of a road: the whole of it, or the stretch between two kilometre points. */
export interface AskedRoad {
  road: string;
  from?: number;
  to?: number;
}

/** A road and where it runs, or where the stretch asked for does; null while nothing says where. */
export interface RoadCourse {
  road: string;
  course: MultiLineStringGeometry | null;
}

/**
 * Where roads run, for a map to draw a few of them: those the visitor follows, each whole or along
 * the stretch they follow of it. One request brings the lines of all those not known yet, lighter
 * than a road's own page draws it, and each is kept while the visit lasts, since a road does not
 * move: following another one fetches that one alone. A stretch the server cannot place along its
 * road comes as the whole road, which holds it. Should the request fail, its roads are drawn nowhere
 * and asked for again next time.
 */
@Injectable({ providedIn: 'root' })
export class RoadCourses {
  private readonly api = inject(Api);
  /** By what was asked, as the request writes it; null for what the server knows nothing to draw of. */
  private readonly known = new Map<string, MultiLineStringGeometry | null>();

  /** The courses of these roads, in their order. */
  of(asked: readonly AskedRoad[]): Observable<RoadCourse[]> {
    const all = () =>
      asked.map((one) => ({ road: one.road, course: this.known.get(written(one)) ?? null }));
    const missing = asked.filter((one) => !this.known.has(written(one)));
    if (missing.length === 0) {
      return of(all());
    }
    return this.api.invoke(traces, { roads: [...new Set(missing.map(written))] }).pipe(
      map((found) => {
        const answered = new Map(
          found.map(({ code, from, to, trace }) => [
            written({ road: code, ...(from !== null && to !== null ? { from, to } : {}) }),
            trace,
          ]),
        );
        for (const one of missing) {
          // The stretch asked for, or else the whole road, when that is what came for it.
          this.known.set(
            written(one),
            answered.get(written(one)) ?? answered.get(one.road) ?? null,
          );
        }
        return all();
      }),
      catchError(() => of(all())),
    );
  }
}

/**
 * A road as the request asks for it: its code, and for a stretch its two kilometre points to the
 * tenth, the lower first ("AP-8:88.5-103.6").
 */
function written({ road, from, to }: AskedRoad): string {
  if (from === undefined || to === undefined) {
    return road;
  }
  const tenths = (km: number) => Math.round(km * 10) / 10;
  return `${road}:${tenths(Math.min(from, to))}-${tenths(Math.max(from, to))}`;
}

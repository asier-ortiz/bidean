import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';
import { Api } from '../api/api';
import { road } from '../api/fn/roads/road';
import { MultiLineStringGeometry } from '../api/models';

/** A road and where it runs; null while nothing says where. */
export interface RoadCourse {
  road: string;
  course: MultiLineStringGeometry | null;
}

/**
 * Where roads run, for a map to draw a few of them: those the visitor follows. Each road is asked
 * for once and kept while the visit lasts, since a road does not move: following another one fetches
 * that one alone. A road that cannot be fetched is drawn nowhere, and asked for again next time.
 */
@Injectable({ providedIn: 'root' })
export class RoadCourses {
  private readonly api = inject(Api);
  private readonly known = new Map<string, Observable<RoadCourse>>();

  /** The courses of these roads, in their order, once every one has answered. */
  of(codes: readonly string[]): Observable<RoadCourse[]> {
    return codes.length === 0 ? of([]) : forkJoin(codes.map((code) => this.one(code)));
  }

  private one(code: string): Observable<RoadCourse> {
    let course = this.known.get(code);
    if (!course) {
      course = this.api.invoke(road, { code }).pipe(
        map((detail) => ({ road: code, course: detail.trace ?? null })),
        catchError(() => {
          this.known.delete(code);
          return of({ road: code, course: null });
        }),
        shareReplay(1),
      );
      this.known.set(code, course);
    }
    return course;
  }
}

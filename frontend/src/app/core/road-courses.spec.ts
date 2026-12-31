import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiConfiguration } from '../api/api-configuration';
import { MultiLineStringGeometry } from '../api/models';
import { RoadCourse, RoadCourses } from './road-courses';

describe('RoadCourses', () => {
  const line: MultiLineStringGeometry = {
    type: 'MultiLineString',
    coordinates: [
      [
        [-2.9, 43.2],
        [-2.8, 43.1],
      ],
    ],
  };

  function create() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
    return { courses: TestBed.inject(RoadCourses), http: TestBed.inject(HttpTestingController) };
  }

  it('asks once for the roads it does not know, all in one request', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of([{ road: 'AP-8' }, { road: 'N-1' }]).subscribe((all) => got.push(all));
    // The N-1 is in the answer's silence: nothing says where it runs.
    http
      .expectOne('/api/v1/roads/traces?roads=AP-8&roads=N-1')
      .flush([{ code: 'AP-8', from: null, to: null, trace: line }]);
    expect(got).toEqual([
      [
        { road: 'AP-8', course: line },
        { road: 'N-1', course: null },
      ],
    ]);

    // One road more followed: that one alone is fetched, the silent one included in what is known.
    courses
      .of([{ road: 'AP-8' }, { road: 'N-1' }, { road: 'A-8' }])
      .subscribe((all) => got.push(all));
    http
      .expectOne('/api/v1/roads/traces?roads=A-8')
      .flush([{ code: 'A-8', from: null, to: null, trace: line }]);
    expect(got[1]).toEqual([
      { road: 'AP-8', course: line },
      { road: 'N-1', course: null },
      { road: 'A-8', course: line },
    ]);

    // Nothing new: nothing asked.
    courses.of([{ road: 'A-8' }, { road: 'AP-8' }]).subscribe((all) => got.push(all));
    expect(got[2].map((course) => course.road)).toEqual(['A-8', 'AP-8']);
    http.verify();
  });

  it('draws nowhere the roads of a request that fails, and asks for them again next time', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of([{ road: 'AP-8' }]).subscribe((all) => got.push(all));
    http
      .expectOne('/api/v1/roads/traces?roads=AP-8')
      .flush('', { status: 503, statusText: 'Unavailable' });
    expect(got).toEqual([[{ road: 'AP-8', course: null }]]);

    courses.of([{ road: 'AP-8' }]).subscribe((all) => got.push(all));
    http
      .expectOne('/api/v1/roads/traces?roads=AP-8')
      .flush([{ code: 'AP-8', from: null, to: null, trace: line }]);
    expect(got[1]).toEqual([{ road: 'AP-8', course: line }]);
  });

  it('asks for the stretch followed of a road, and keeps it apart from the whole road', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];
    const stretch: MultiLineStringGeometry = {
      type: 'MultiLineString',
      coordinates: [
        [
          [-2.85, 43.15],
          [-2.8, 43.1],
        ],
      ],
    };

    // The kilometres to the tenth and the lower first, whatever the order they come in.
    courses
      .of([{ road: 'AP-8', from: 103.6, to: 88.5 }, { road: 'N-1' }])
      .subscribe((all) => got.push(all));
    http
      .expectOne('/api/v1/roads/traces?roads=AP-8%3A88.5-103.6&roads=N-1')
      .flush([{ code: 'AP-8', from: 88.5, to: 103.6, trace: stretch }]);
    expect(got[0]).toEqual([
      { road: 'AP-8', course: stretch },
      { road: 'N-1', course: null },
    ]);

    // The same road whole, as a drive's page may draw it, is another thing to ask for; and so is
    // another stretch of it.
    courses.of([{ road: 'AP-8' }, { road: 'AP-8', from: 4.7, to: 12.4 }]).subscribe((all) => {
      got.push(all);
    });
    http.expectOne('/api/v1/roads/traces?roads=AP-8&roads=AP-8%3A4.7-12.4').flush([
      { code: 'AP-8', from: null, to: null, trace: line },
      { code: 'AP-8', from: 4.7, to: 12.4, trace: stretch },
    ]);
    expect(got[1]).toEqual([
      { road: 'AP-8', course: line },
      { road: 'AP-8', course: stretch },
    ]);

    // And the first stretch is still known.
    courses.of([{ road: 'AP-8', from: 88.5, to: 103.6 }]).subscribe((all) => got.push(all));
    expect(got[2]).toEqual([{ road: 'AP-8', course: stretch }]);
    http.verify();
  });

  it('draws the whole road when that is what comes for a stretch', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of([{ road: 'BI-631', from: 9.3, to: 34.9 }]).subscribe((all) => got.push(all));
    // Nothing places the stretch along the road: the answer is the road, with no kilometres.
    http
      .expectOne('/api/v1/roads/traces?roads=BI-631%3A9.3-34.9')
      .flush([{ code: 'BI-631', from: null, to: null, trace: line }]);

    expect(got).toEqual([[{ road: 'BI-631', course: line }]]);
    // Known for the stretch alone: the road asked for whole is asked for.
    courses.of([{ road: 'BI-631' }]).subscribe((all) => got.push(all));
    http
      .expectOne('/api/v1/roads/traces?roads=BI-631')
      .flush([{ code: 'BI-631', from: null, to: null, trace: line }]);
    http.verify();
  });

  it('has nothing to ask for when no road is followed', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of([]).subscribe((all) => got.push(all));

    expect(got).toEqual([[]]);
    http.verify();
  });
});

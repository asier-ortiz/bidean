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

  it('asks for each road once, however often its course is wanted', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of(['AP-8', 'N-1']).subscribe((all) => got.push(all));
    http.expectOne('/api/v1/roads/AP-8').flush({ trace: line });
    http.expectOne('/api/v1/roads/N-1').flush({ trace: null });
    expect(got).toEqual([
      [
        { road: 'AP-8', course: line },
        { road: 'N-1', course: null },
      ],
    ]);

    // One road more followed: that one alone is fetched.
    courses.of(['AP-8', 'N-1', 'A-8']).subscribe((all) => got.push(all));
    http.expectOne('/api/v1/roads/A-8').flush({ trace: line });
    expect(got[1].map((course) => course.road)).toEqual(['AP-8', 'N-1', 'A-8']);
    http.verify();
  });

  it('draws nowhere a road that cannot be fetched, and asks for it again next time', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of(['AP-8']).subscribe((all) => got.push(all));
    http.expectOne('/api/v1/roads/AP-8').flush('', { status: 503, statusText: 'Unavailable' });
    expect(got).toEqual([[{ road: 'AP-8', course: null }]]);

    courses.of(['AP-8']).subscribe((all) => got.push(all));
    http.expectOne('/api/v1/roads/AP-8').flush({ trace: line });
    expect(got[1]).toEqual([{ road: 'AP-8', course: line }]);
  });

  it('has nothing to ask for when no road is followed', () => {
    const { courses, http } = create();
    const got: RoadCourse[][] = [];

    courses.of([]).subscribe((all) => got.push(all));

    expect(got).toEqual([[]]);
    http.verify();
  });
});

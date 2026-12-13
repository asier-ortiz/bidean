import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Road } from '../api/models';
import { RoadSearch } from './road-search';

describe('RoadSearch', () => {
  const roads: Road[] = [
    road('A-1', 0),
    road('A-8', 1),
    road('AP-1', 3),
    road('AP-68', 4),
    road('AP-8', 17),
    road('N-1', 5),
  ];

  function create() {
    TestBed.configureTestingModule({ imports: [RoadSearch], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(RoadSearch);
    fixture.componentRef.setInput('roads', roads);
    return fixture;
  }

  it('offers the busiest roads before anything is typed', () => {
    const search = create().componentInstance;

    expect(
      search['matches']()
        .map((r: Road) => r.code)
        .slice(0, 3),
    ).toEqual(['AP-8', 'N-1', 'AP-68']);
  });

  it('matches roads by the start of their code, in any spelling', () => {
    const search = create().componentInstance;

    search['query'].set('ap6');
    expect(search['matches']().map((r: Road) => r.code)).toEqual(['AP-68']);

    search['query'].set('n-i');
    expect(search['matches']().map((r: Road) => r.code)).toEqual(['N-1']);
  });

  it('opens the page of the road typed', () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance['query'].set('ap 68');

    fixture.componentInstance['submit'](new Event('submit'));

    expect(navigate).toHaveBeenCalledWith('/carretera/ap-68');
  });

  it('says so when what was typed is not a road', async () => {
    const fixture = create();
    fixture.componentInstance['query'].set('bilbao');

    fixture.componentInstance['submit'](new Event('submit'));
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Escribe un código de carretera',
    );
  });
});

function road(code: string, activeIncidents: number): Road {
  return {
    code,
    slug: code.toLowerCase(),
    kmFrom: 0,
    kmTo: 100,
    activeIncidents,
    upcomingIncidents: 0,
    cameras: 0,
    pastIncidents: 0,
  };
}

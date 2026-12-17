import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Road } from '../api/models';
import { RoadMatch } from '../core/road-finder';
import { RoadSearch } from './road-search';

describe('RoadSearch', () => {
  const roads: Road[] = [
    road('A-1', 0),
    road('A-8', 1, ['Galdakao', 'Bilbao', 'Muskiz']),
    road('AP-1', 3),
    road('AP-68', 4, ['Bilbao', 'Zambrana']),
    road('AP-8', 17),
    road('BI-631', 0, ['Bilbao', 'Mungia', 'Bermeo']),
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
        .map((m: RoadMatch) => m.road.code)
        .slice(0, 3),
    ).toEqual(['AP-8', 'N-1', 'AP-68']);
  });

  it('matches roads by the start of their code, in any spelling', () => {
    const search = create().componentInstance;

    search['query'].set('ap6');
    expect(search['matches']().map((m: RoadMatch) => m.road.code)).toEqual(['AP-68']);

    search['query'].set('n-i');
    expect(search['matches']().map((m: RoadMatch) => m.road.code)).toEqual(['N-1']);
  });

  it('opens the page of the road typed', () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance['query'].set('ap 68');

    fixture.componentInstance['submit'](new Event('submit'));

    expect(navigate).toHaveBeenCalledWith('/carretera/ap-68');
  });

  it('opens the only road through the town typed', () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance['query'].set('mungia');

    fixture.componentInstance['submit'](new Event('submit'));

    expect(navigate).toHaveBeenCalledWith('/carretera/bi-631');
  });

  it('lets the user choose among the roads through a town', async () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance['query'].set('bilbao');
    await fixture.whenStable();

    fixture.componentInstance['submit'](new Event('submit'));
    await fixture.whenStable();

    expect(navigate).not.toHaveBeenCalled();
    const options = [...document.querySelectorAll('mat-option')].map((option) =>
      option.textContent?.replace(/\s+/g, ' ').trim(),
    );
    // Each road with its ends and the town it was found by.
    expect(options).toHaveLength(3);
    expect(options[0]).toContain('A-8');
    expect(options[0]).toContain('Galdakao – Muskiz');
    expect(options[0]).toContain('pasa por Bilbao');
  });

  it('says so when what was typed is not a road', async () => {
    const fixture = create();
    fixture.componentInstance['query'].set('xyz');

    fixture.componentInstance['submit'](new Event('submit'));
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Escribe un código de carretera',
    );
  });
});

function road(code: string, activeIncidents: number, towns: string[] = []): Road {
  return {
    code,
    slug: code.toLowerCase(),
    kmFrom: 0,
    kmTo: 100,
    activeIncidents,
    upcomingIncidents: 0,
    cameras: 0,
    pastIncidents: 0,
    inHistory: true,
    towns,
  };
}

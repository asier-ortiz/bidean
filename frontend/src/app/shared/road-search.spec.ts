import { TestBed } from '@angular/core/testing';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { Router, provideRouter } from '@angular/router';
import { Road, TownSummary } from '../api/models';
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

  describe('with the towns', () => {
    const towns: TownSummary[] = [
      town('bilbao', 'Bilbao', 350_975),
      town('bidania-goiatz', 'Bidania-Goiatz', 500, ['Bidegoian'], ['bidegoian']),
      town('mungia', 'Mungia', 18_000),
      town(
        'donostia-san-sebastian',
        'Donostia/San Sebastián',
        189_507,
        [],
        ['san-sebastian', 'donostia'],
      ),
      town('san-millan-donemiliaga', 'San Millán/Donemiliaga', 700),
    ];

    function createWithTowns() {
      const fixture = create();
      fixture.componentRef.setInput('towns', towns);
      return fixture;
    }

    it('offers the town typed above the roads through it', async () => {
      const fixture = createWithTowns();
      fixture.componentInstance['query'].set('bilb');
      await fixture.whenStable();
      fixture.componentInstance['trigger']().openPanel();
      await fixture.whenStable();

      const options = [...document.querySelectorAll('mat-option')].map((option) =>
        option.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(options).toHaveLength(4);
      expect(options[0]).toBe('Bilbao Localidad Álava');
      expect(options[1]).toContain('A-8');
    });

    it('says which other name a town was found by', async () => {
      const fixture = createWithTowns();
      fixture.componentInstance['query'].set('bidego');
      await fixture.whenStable();
      fixture.componentInstance['trigger']().openPanel();
      await fixture.whenStable();

      expect(document.querySelector('mat-option')?.textContent?.replace(/\s+/g, ' ')).toContain(
        'Bidania-Goiatz Localidad Álava también llamada Bidegoian',
      );
    });

    it('opens the page of the town typed, rather than one of its roads', () => {
      const fixture = createWithTowns();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.componentInstance['query'].set('Bilbao');

      fixture.componentInstance['submit'](new Event('submit'));

      expect(navigate).toHaveBeenCalledWith('/localidad/bilbao');
    });

    it('waits for the towns when Enter comes before them, then opens the town typed', async () => {
      const fixture = create();
      fixture.componentRef.setInput('townsPending', true);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.componentInstance['query'].set('Bilbao');

      fixture.componentInstance['submit'](new Event('submit'));
      await fixture.whenStable();
      // Without the towns it would open the list of roads through Bilbao, or say there is no such road.
      expect(navigate).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Escribe un código');

      fixture.componentRef.setInput('towns', towns);
      fixture.componentRef.setInput('townsPending', false);
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledWith('/localidad/bilbao');
    });

    it('opens a road typed at once, towns or no towns, and drops an Enter typed over', async () => {
      const fixture = create();
      fixture.componentRef.setInput('townsPending', true);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      fixture.componentInstance['query'].set('Bilbao');
      fixture.componentInstance['submit'](new Event('submit'));
      fixture.componentInstance['type']('Bilbao, no');
      fixture.componentRef.setInput('towns', towns);
      fixture.componentRef.setInput('townsPending', false);
      await fixture.whenStable();
      expect(navigate).not.toHaveBeenCalled();

      fixture.componentRef.setInput('townsPending', true);
      fixture.componentInstance['query'].set('ap68');
      fixture.componentInstance['submit'](new Event('submit'));
      expect(navigate).toHaveBeenCalledWith('/carretera/ap-68');
    });

    it('opens a town typed by one of its two names, though others share a word of it', () => {
      const fixture = createWithTowns();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      // "San" would be two towns; "San Sebastián" is one of Donostia's names.
      fixture.componentInstance['query'].set('san sebastian');

      fixture.componentInstance['submit'](new Event('submit'));

      expect(navigate).toHaveBeenCalledWith('/localidad/donostia-san-sebastian');
    });

    it('lets the user choose when what was typed could be several towns', async () => {
      const fixture = createWithTowns();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.componentInstance['query'].set('san');
      await fixture.whenStable();

      fixture.componentInstance['submit'](new Event('submit'));
      await fixture.whenStable();

      expect(navigate).not.toHaveBeenCalled();
      expect(document.querySelectorAll('mat-option')).toHaveLength(2);
    });

    it('still opens a road whose code starts with what was typed', () => {
      const fixture = createWithTowns();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      // "bi" is the start of Bilbao and of Bidania-Goiatz, and of the BI-631.
      fixture.componentInstance['query'].set('bi');

      fixture.componentInstance['submit'](new Event('submit'));

      expect(navigate).toHaveBeenCalledWith('/carretera/bi-631');
    });

    it('opens the page of a town chosen from the list', () => {
      const fixture = createWithTowns();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      fixture.componentInstance['select']({
        option: { value: 'town:mungia' },
      } as MatAutocompleteSelectedEvent);

      expect(navigate).toHaveBeenCalledWith('/localidad/mungia');
    });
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

function town(
  slug: string,
  name: string,
  population: number,
  otherNames: string[] = [],
  aliases: string[] = [],
): TownSummary {
  return { slug, name, province: 'ARABA', otherNames, aliases, population };
}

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

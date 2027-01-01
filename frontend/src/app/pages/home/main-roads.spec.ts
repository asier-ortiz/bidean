import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MainRoads } from './main-roads';

describe('MainRoads', () => {
  it('names what the roads are, and says what is in force on each', async () => {
    TestBed.configureTestingModule({ imports: [MainRoads], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(MainRoads);
    fixture.componentRef.setInput('roads', [
      { code: 'AP-8', incidents: 3, works: 15 },
      { code: 'AP-68', incidents: 0, works: 1 },
      { code: 'A-1', incidents: 0, works: 0 },
    ]);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
    /** What a screen reader says of a link: its text without what is hidden from it. */
    const spoken = (link: Element) => {
      const copy = link.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
      return text(copy);
    };

    // A caption in sight, which also names the navigation for a screen reader: the roads alone,
    // without what the page puts at the end of the caption's line.
    const navigation = host.querySelector('[role="navigation"]')!;
    expect(text(host.querySelector('#' + navigation.getAttribute('aria-labelledby'))!)).toBe(
      'Carreteras principales',
    );
    const roads = [...navigation.querySelectorAll('a')];
    expect(roads.map((road) => road.getAttribute('href'))).toEqual([
      '/carretera/ap-8',
      '/carretera/ap-68',
      '/carretera/a-1',
    ]);
    // What is news counts before the roadworks, which are said only when there is nothing else.
    expect(spoken(roads[0])).toBe('AP-8 3 incidencias');
    expect(spoken(roads[1])).toBe('AP-68 1 obra');
    expect(spoken(roads[2])).toBe('A-1');
    expect(roads.map((road) => road.querySelector('.count')?.textContent?.trim())).toEqual([
      '3',
      '1',
      undefined,
    ]);
  });
});

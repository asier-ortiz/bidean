import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RoadTowns } from './road-towns';

describe('RoadTowns', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  async function create(towns: string[], slugs: Record<string, string> = {}) {
    const fixture = TestBed.createComponent(RoadTowns);
    fixture.componentRef.setInput('towns', towns);
    fixture.componentRef.setInput('slugs', slugs);
    await fixture.whenStable();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('names every town along the road, each with its page when it has one', async () => {
    const { host } = await create(['Bilbao', 'Orozko', 'Zambrana'], {
      Bilbao: 'bilbao',
      Zambrana: 'zambrana',
    });

    expect(host.querySelector('.list')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Bilbao · Orozko · Zambrana',
    );
    expect([...host.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/localidad/bilbao',
      '/localidad/zambrana',
    ]);
  });

  it('folds the towns in the middle of a long road, and offers them only then', async () => {
    const { fixture, host } = await create([
      'Bilbao',
      'Arrigorriaga',
      'Ugao',
      'Arakaldo',
      'Orozko',
      'Zuia',
      'Zambrana',
    ]);
    const names = (selector: string) =>
      [...host.querySelectorAll(selector)].map((town) =>
        town.textContent?.replace(/[\s·…]+/g, ' ').trim(),
      );

    // The first three and the last stay; the gap is marked after the third.
    expect(names('.middle')).toEqual(['Arakaldo', 'Orozko', 'Zuia']);
    expect(host.querySelector('.list')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Ugao · … · Arakaldo',
    );
    const toggle = host.querySelector('button')!;
    expect(toggle.textContent).toContain('Ver las 7 localidades');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(host.querySelector('.towns')?.classList).toContain('expanded');
    expect(toggle.textContent).toContain('Ver menos');

    // Another road starts folded.
    fixture.componentRef.setInput('towns', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    await fixture.whenStable();
    expect(host.querySelector('.towns')?.classList).not.toContain('expanded');
  });

  it('shows every town of a road with a few, with nothing to unfold', async () => {
    const { host } = await create(['Bilbao', 'Ugao', 'Arakaldo', 'Orozko', 'Zuia', 'Zambrana']);

    expect(host.querySelectorAll('.middle')).toHaveLength(0);
    expect(host.querySelector('.gap')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
  });
});

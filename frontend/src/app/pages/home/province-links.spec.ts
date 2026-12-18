import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Incident } from '../../core/incidents';
import { ProvinceLinks } from './province-links';

describe('ProvinceLinks', () => {
  it('counts what is in force in each province and leads to its page', async () => {
    TestBed.configureTestingModule({ imports: [ProvinceLinks], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ProvinceLinks);
    fixture.componentRef.setInput('incidents', [
      within('1', ['BIZKAIA']),
      within('2', ['BIZKAIA']),
      // A stretch across the limit is in both.
      within('3', ['ARABA', 'BIZKAIA']),
      within('4', []),
    ]);
    await fixture.whenStable();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];
    expect(links.map((link) => link.querySelector('.name')?.textContent)).toEqual([
      'Álava',
      'Bizkaia',
      'Gipuzkoa',
    ]);
    expect(links.map((link) => link.querySelector('.count')?.textContent)).toEqual(['1', '3', '0']);
    // Read out whole, the figure alone saying nothing: the one drawn is hidden from whoever listens.
    const heard = links[1].cloneNode(true) as HTMLElement;
    heard.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    expect(heard.textContent?.replace(/\s+/g, ' ').trim()).toBe('Bizkaia 3 incidencias');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/provincia/araba-alava',
      '/provincia/bizkaia',
      '/provincia/gipuzkoa',
    ]);
  });
});

function within(id: string, provinces: Incident['properties']['provinces']): Incident {
  return { type: 'Feature', id, geometry: null, properties: { provinces } } as unknown as Incident;
}

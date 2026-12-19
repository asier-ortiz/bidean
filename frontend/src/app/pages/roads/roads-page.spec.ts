import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import { Road } from '../../api/models';
import { RoadsPage } from './roads-page';

describe('RoadsPage', () => {
  const roads: Road[] = [
    road('A-8', 2, ['Galdakao', 'Bilbao', 'Muskiz']),
    road('AP-68', 0, ['Bilbao', 'Zambrana']),
    road('A-2124', 0, ['Laguardia']),
    road('BI-631', 1, ['Bilbao', 'Mungia', 'Bermeo']),
    road('BI-634', 0, ['Mungia']),
    road('GI-20', 0, []),
    road('N-634', 0, ['Donostia-San Sebastián', 'Muskiz']),
  ];

  async function open() {
    TestBed.configureTestingModule({
      imports: [RoadsPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        // The follow star talks to the alerts, which need a service worker the tests do not have.
        { provide: SwPush, useValue: { isEnabled: false } },
      ],
    });
    const fixture = TestBed.createComponent(RoadsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/roads').flush(roads);
    await fixture.whenStable();
    return fixture;
  }

  function groups(page: HTMLElement) {
    return [...page.querySelectorAll('details')].map((group) => ({
      name: group.querySelector('h2')?.textContent?.trim(),
      open: group.open,
      roads: [...group.querySelectorAll('.row')].map((row) =>
        [...row.querySelectorAll('bd-road-badge, .ends, .town, .active')]
          .map((part) => part.textContent?.replace(/\s+/g, ' ').trim())
          .join(' '),
      ),
    }));
  }

  it('lists every road by network with the towns at its ends', async () => {
    const page = (await open()).nativeElement as HTMLElement;

    expect(groups(page)).toEqual([
      {
        name: 'Autopistas y autovías',
        open: true,
        roads: ['A-8 Galdakao – Muskiz 2 incidencias', 'AP-68 Bilbao – Zambrana'],
      },
      {
        name: 'Carreteras nacionales',
        open: true,
        roads: ['N-634 Donostia-San Sebastián – Muskiz'],
      },
      { name: 'Carreteras de Álava', open: false, roads: ['A-2124 Laguardia'] },
      {
        name: 'Carreteras de Bizkaia',
        open: false,
        roads: ['BI-631 Bilbao – Bermeo 1 incidencia', 'BI-634 Mungia'],
      },
      { name: 'Carreteras de Gipuzkoa', open: false, roads: ['GI-20'] },
    ]);
    expect(page.querySelector('a.row')?.getAttribute('href')).toBe('/carretera/a-8');
  });

  it('narrows the list to the roads through a town, opening their groups', async () => {
    const fixture = await open();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.value = 'mungia';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(groups(fixture.nativeElement)).toEqual([
      {
        name: 'Carreteras de Bizkaia',
        open: true,
        roads: ['BI-631 Bilbao – Bermeo pasa por Mungia 1 incidencia', 'BI-634 Mungia'],
      },
    ]);
  });

  it('says so when no road matches', async () => {
    const fixture = await open();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.value = 'xyz';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.empty')?.textContent).toContain('Ninguna carretera coincide');
    expect(page.querySelectorAll('.group')).toHaveLength(0);

    // The way back to the whole list, with the field ready to be typed in again.
    const clear = page.querySelector('button.clear') as HTMLButtonElement;
    expect(clear.textContent?.trim()).toBe('Quitar el filtro');
    clear.click();
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(page.querySelector('.empty')).toBeNull();
    expect(page.querySelectorAll('.group').length).toBeGreaterThan(0);
    expect(document.activeElement).toBe(input);
  });
});

function road(code: string, activeIncidents: number, towns: string[]): Road {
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

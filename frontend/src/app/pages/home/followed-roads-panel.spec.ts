import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import { Road } from '../../api/models';
import { AlertSettings } from '../../core/alert-settings';
import { Incident } from '../../core/incidents';
import { IncidentStore } from '../../core/incident-store';
import { FollowedRoadsPanel } from './followed-roads-panel';

describe('FollowedRoadsPanel', () => {
  const roads = [road('AP-68', ['Bilbao', 'Orozko', 'Zambrana']), road('BI-631', [])];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: SwPush, useValue: { isEnabled: false } },
        {
          provide: IncidentStore,
          useValue: { loaded: () => true, inForce: () => [accident('AP-68', 12), works('AP-68')] },
        },
      ],
    });
    // Read from storage after the first render, as in the browser.
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({ version: 1, roads: ['AP-68', 'BI-631'] }),
    );
  });

  it('shows each followed road with its ends and what is in force on it', async () => {
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.row')].map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(rows[0]).toContain('AP-68');
    expect(rows[0]).toContain('Bilbao – Zambrana');
    expect(rows[0]).toContain('Accidente');
    expect(rows[0]).toContain('y 1 más');
    expect(rows[1]).toContain('Sin incidencias en vigor');
    expect(rows[0]).not.toContain('Cargando');
  });

  it('says the stretch a road is followed along, and tells only of what is in force on it', async () => {
    // As a drive towards Bilbao leaves it followed.
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({
        version: 3,
        roads: [{ road: 'AP-68', way: 'DECREASING', from: 20, to: 30 }],
      }),
    );
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const row = (fixture.nativeElement as HTMLElement)
      .querySelector('.row')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();

    expect(row).toContain('km 20–30 · Hacia Bilbao');
    // The stretch takes the place of the road's ends: a narrow screen would cut the line at them.
    expect(row).not.toContain('Zambrana');
    // The accident at kilometre 12 is off the stretch; the works, published with no kilometre,
    // could be anywhere on the road.
    expect(row).not.toContain('Accidente');
    expect(row).toContain('Obras');
    expect(row).not.toContain('más');
  });

  it('offers the notifications in a line of its own while they are off', async () => {
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const offer = element.querySelector<HTMLButtonElement>('button.notify')!;

    expect(offer.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Activar notificaciones Te avisamos cuando pase algo en ellas.',
    );
    // Beside the heading there is nothing to say yet.
    expect(element.querySelector('.head bd-alert-button')).toBeNull();

    const settings = TestBed.inject(AlertSettings);
    expect(settings.open()).toBe(false);
    offer.click();
    expect(settings.open()).toBe(true);
  });

  it('says when the notifications come once they are on, and offers them no more', async () => {
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({
        version: 2,
        roads: [{ road: 'AP-68' }],
        alert: { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true },
      }),
    );
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('button.notify')).toBeNull();
    expect(
      element.querySelector('.head bd-alert-button')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe('Notificaciones: lun–vie 07:00–09:30');
  });

  it('says which road is pointed at, by the pointer or the keyboard, and when none is', async () => {
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const pointed: (string | null)[] = [];
    fixture.componentInstance.pointed.subscribe((road) => pointed.push(road));
    const rows = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.row'),
    ];

    rows[0].dispatchEvent(new MouseEvent('mouseenter'));
    rows[0].dispatchEvent(new MouseEvent('mouseleave'));
    rows[1].dispatchEvent(new FocusEvent('focus'));
    rows[1].dispatchEvent(new FocusEvent('blur'));

    expect(pointed).toEqual(['AP-68', null, 'BI-631', null]);
  });

  it('says that it is loading while the incidents come, with a shape where each state will be', async () => {
    TestBed.overrideProvider(IncidentStore, {
      useValue: { loaded: () => false, error: () => undefined, inForce: () => [] },
    });
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const states = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.state')];

    expect(states.map((state) => state.textContent?.trim())).toEqual(['Cargando…', 'Cargando…']);
    expect(
      states.map((state) => state.querySelector('.skeleton')?.getAttribute('aria-hidden')),
    ).toEqual(['true', 'true']);
  });

  it('says there is no data, rather than loading for ever, when the incidents did not come', async () => {
    TestBed.overrideProvider(IncidentStore, {
      useValue: { loaded: () => false, error: () => new Error('502'), inForce: () => [] },
    });
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    fixture.componentRef.setInput('roads', roads);
    await fixture.whenStable();
    const states = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.state')].map(
      (state) => state.textContent?.trim(),
    );

    expect(states).toEqual(['Sin datos ahora mismo', 'Sin datos ahora mismo']);
  });

  it('puts the roads with something in force first and folds the clear ones past five', async () => {
    follow(['N-1', 'N-622', 'A-8', 'A-1', 'GI-20', 'BI-631', 'AP-68']);
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(badges(element)).toEqual(['AP-68', 'N-1', 'N-622', 'A-8', 'A-1']);
    const toggle = element.querySelector<HTMLButtonElement>('.more-roads')!;
    expect(toggle.textContent?.trim()).toBe('Y 2 carreteras más, sin incidencias');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();

    expect(badges(element)).toEqual(['AP-68', 'N-1', 'N-622', 'A-8', 'A-1', 'GI-20', 'BI-631']);
    expect(toggle.textContent?.trim()).toBe('Ver menos');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('says so when a followed road is closed, roadworks included', async () => {
    follow(['BI-631', 'AP-68']);
    TestBed.overrideProvider(IncidentStore, {
      useValue: {
        loaded: () => true,
        inForce: () => [accident('AP-68', 12), closedByWorks('BI-631')],
      },
    });
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    await fixture.whenStable();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.row')].map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(rows[0]).toContain('BI-631');
    expect(rows[0]).toContain('Paso cortado');
    expect(rows[1]).not.toContain('Paso cortado');
  });

  it('never folds a road with something in force', async () => {
    const codes = ['N-1', 'N-622', 'A-8', 'A-1', 'GI-20', 'BI-631'];
    follow(codes);
    TestBed.overrideProvider(IncidentStore, {
      useValue: { loaded: () => true, inForce: () => codes.map((code) => accident(code, 3)) },
    });
    const fixture = TestBed.createComponent(FollowedRoadsPanel);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(badges(element)).toEqual(codes);
    expect(element.querySelector('.more-roads')).toBeNull();
  });
});

function follow(codes: string[]): void {
  localStorage.setItem('bidean.roads', JSON.stringify({ version: 1, roads: codes }));
}

function badges(element: HTMLElement): (string | undefined)[] {
  return [...element.querySelectorAll('.row bd-road-badge')].map((badge) =>
    badge.textContent?.trim(),
  );
}

function road(code: string, towns: string[]): Road {
  return {
    code,
    slug: code.toLowerCase(),
    kmFrom: 0,
    kmTo: 80,
    activeIncidents: 0,
    upcomingIncidents: 0,
    cameras: 0,
    pastIncidents: 0,
    inHistory: true,
    towns,
  };
}

function accident(road: string, km: number): Incident {
  return incident('a', road, 'ACCIDENT', km);
}

function works(road: string): Incident {
  return incident('w', road, 'ROADWORKS', null);
}

function closedByWorks(road: string): Incident {
  const closed = incident('c', road, 'ROADWORKS', 2);
  return { ...closed, properties: { ...closed.properties, trafficImpact: 'impossible' } };
}

function incident(id: string, road: string, type: string, km: number | null): Incident {
  return {
    type: 'Feature',
    id,
    geometry: null,
    properties: {
      type,
      detail: 'unknown',
      road,
      kmFrom: km,
      kmTo: null,
      // An hour ago, whenever the test runs: an accident published for hours may be over and goes last.
      validFrom: new Date(Date.now() - 3600_000).toISOString(),
      upcoming: false,
    },
  } as unknown as Incident;
}

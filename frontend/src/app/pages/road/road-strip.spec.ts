import { TestBed } from '@angular/core/testing';
import { FeatureCameraProperties } from '../../api/models';
import { Incident } from '../../core/incidents';
import { RoadStrip } from './road-strip';

describe('RoadStrip', () => {
  async function strip(incidents: Incident[], cameras: FeatureCameraProperties[] = []) {
    const fixture = TestBed.createComponent(RoadStrip);
    fixture.componentRef.setInput('kmFrom', 0);
    fixture.componentRef.setInput('kmTo', 100);
    fixture.componentRef.setInput('incidents', incidents);
    fixture.componentRef.setInput('cameras', cameras);
    const picked: string[][] = [];
    const cameraPicked: string[] = [];
    fixture.componentInstance.incidentsSelected.subscribe((ids) => picked.push(ids));
    fixture.componentInstance.cameraSelected.subscribe((id) => cameraPicked.push(id));
    await fixture.whenStable();
    return { fixture, host: fixture.nativeElement as HTMLElement, picked, cameraPicked };
  }

  it('picks the incident of a marker of one at once', async () => {
    const { fixture, host, picked } = await strip([
      incident('1', 'ACCIDENT', 10),
      incident('2', 'ROADWORKS', 80),
    ]);

    host.querySelectorAll<HTMLButtonElement>('.marker')[1].click();
    await fixture.whenStable();

    expect(picked).toEqual([['2']]);
    expect(host.querySelector('.marker-list')).toBeNull();
  });

  it('lists what a marker of several holds, along the road, to pick one', async () => {
    // Half a kilometre apart on a 100 km strip: one marker.
    const { fixture, host, picked } = await strip([
      incident('far', 'ROADWORKS', 40.5),
      incident('near', 'ACCIDENT', 40),
    ]);
    const marker = host.querySelector<HTMLButtonElement>('.marker')!;
    expect(marker.getAttribute('aria-expanded')).toBe('false');

    marker.click();
    await fixture.whenStable();
    expect(marker.getAttribute('aria-expanded')).toBe('true');
    const items = [...host.querySelectorAll<HTMLButtonElement>('.marker-list button')];
    expect(items.map((item) => item.textContent!.trim())).toEqual([
      'Accidente, km 40',
      'Obras, km 40,5',
    ]);
    expect(picked).toEqual([]);

    items[1].click();
    await fixture.whenStable();
    expect(picked).toEqual([['far']]);
    expect(host.querySelector('.marker-list')).toBeNull();
  });

  it('gives a closed road the no-entry sign, before anything else at its marker', async () => {
    // Roadworks that let nothing through, half a kilometre from an accident: one marker.
    const works = incident('works', 'ROADWORKS', 40.5);
    Object.assign(works.properties, { kmTo: 42, trafficImpact: 'impossible', junction: false });
    const { fixture, host } = await strip([incident('crash', 'ACCIDENT', 40), works]);
    const marker = host.querySelector<HTMLButtonElement>('.marker')!;

    expect(marker.classList).toContain('closed');
    expect(marker.querySelector('.pin .bar')).not.toBeNull();
    expect(marker.querySelector('.pin bd-icon')).toBeNull();
    expect(host.querySelector('.affected[data-type="ROADWORKS"]')!.classList).toContain('closed');

    marker.click();
    await fixture.whenStable();
    const items = [...host.querySelectorAll<HTMLButtonElement>('.marker-list button')];
    expect(items.map((item) => item.textContent!.trim())).toEqual([
      'Accidente, km 40',
      'Carretera cortada, obras, km 40,5–42',
    ]);
    expect(items[1].querySelector('.item-icon.closed .bar')).not.toBeNull();
  });

  it('gives an announced closure a hollow pin, and does not call the road closed yet', async () => {
    const race = incident('race', 'ROADWORKS', 40);
    Object.assign(race.properties, {
      trafficImpact: 'impossible',
      junction: false,
      upcoming: true,
    });
    const { host } = await strip([race]);
    const marker = host.querySelector<HTMLButtonElement>('.marker')!;

    expect(marker.classList).toContain('upcoming');
    expect(marker.classList).not.toContain('closed');
    expect(marker.querySelector('.pin .bar')).toBeNull();
    expect(marker.getAttribute('aria-label')).toBe('Programada: Obras, km 40');
  });

  it('leads a marker with what is in force, before what is only announced', async () => {
    const race = incident('race', 'ROADWORKS', 40.5);
    Object.assign(race.properties, {
      trafficImpact: 'impossible',
      junction: false,
      upcoming: true,
    });
    const { host } = await strip([race, incident('crash', 'ACCIDENT', 40)]);
    const marker = host.querySelector<HTMLButtonElement>('.marker')!;

    expect(marker.getAttribute('data-type')).toBe('ACCIDENT');
    expect(marker.classList).not.toContain('upcoming');
  });

  it('closes the list on Escape or a press elsewhere', async () => {
    const { fixture, host } = await strip([
      incident('a', 'ACCIDENT', 40),
      incident('b', 'ACCIDENT', 40.2),
    ]);
    host.querySelector<HTMLButtonElement>('.marker')!.click();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(host.querySelector('.marker-list')).toBeNull();

    host.querySelector<HTMLButtonElement>('.marker')!.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(host.querySelector('.marker-list')).toBeNull();
  });

  it('lists the cameras of a camera marker of several', async () => {
    const { fixture, host, cameraPicked } = await strip(
      [],
      [camera('1:1', 'Kukularra', 20), camera('1:2', 'Enekuri', 20.3)],
    );
    host.querySelector<HTMLButtonElement>('.camera')!.click();
    await fixture.whenStable();

    const items = [...host.querySelectorAll<HTMLButtonElement>('.marker-list button')];
    expect(items.map((item) => item.textContent!.trim())).toEqual([
      'Kukularra, km 20',
      'Enekuri, km 20,3',
    ]);
    items[0].click();
    expect(cameraPicked).toEqual(['1:1']);
  });
});

function incident(id: string, type: 'ACCIDENT' | 'ROADWORKS', km: number): Incident {
  return {
    type: 'Feature',
    id,
    geometry: null,
    properties: { type, kmFrom: km, kmTo: null },
  } as unknown as Incident;
}

function camera(id: string, name: string, km: number): FeatureCameraProperties {
  return {
    type: 'Feature',
    id,
    geometry: null,
    properties: {
      name,
      km,
      road: 'BI-631',
      address: null,
      sourceId: '1',
      imageAt: null,
      updatedAt: '2026-12-17T08:00:00Z',
    },
  };
}

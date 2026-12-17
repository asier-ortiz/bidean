import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FeatureCameraProperties } from '../api/models';
import { Incident } from '../core/incidents';
import { NearCamera } from '../core/nearby';
import { IncidentCard } from './incident-card';

describe('IncidentCard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  async function create(incident: Incident, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(IncidentCard);
    fixture.componentRef.setInput('incident', incident);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    return { fixture, card: fixture.nativeElement as HTMLElement };
  }

  it('opens the incident on its road’s page, the whole card being the link', async () => {
    const { card } = await create(accident('AP-68'));
    const link = card.querySelector('a')!;

    expect(card.querySelectorAll('a')).toHaveLength(1);
    expect(link.getAttribute('href')).toBe('/carretera/ap-68#incident-GUID_1');
    expect(link.textContent).toMatch(/Accidente\s*AP-68\s*km 30/);
    expect(card.id).toBe('incident-GUID_1');
  });

  it('leaves the road out on the road’s own page, and says which card the URL points at', async () => {
    const { card } = await create(accident('AP-68'), { showRoad: false, focused: true });
    const link = card.querySelector('a')!;

    expect(link.textContent).not.toContain('AP-68');
    expect(link.getAttribute('aria-current')).toBe('true');
    expect(card.classList).toContain('focused');
  });

  it('is no link when the feed gives no road', async () => {
    const { card } = await create(accident(null));

    expect(card.querySelector('a')).toBeNull();
    expect(card.querySelector('.title')?.textContent).toContain('Accidente');
  });

  it('shows the nearest camera, which opens larger', async () => {
    const near: NearCamera = { camera: camera('Lasarte'), distance: 1700 };
    const { fixture, card } = await create(accident('N-1'), { camera: near });
    const opened: string[] = [];
    fixture.componentInstance.cameraOpened.subscribe((id) => opened.push(id));
    const button = card.querySelector<HTMLButtonElement>('button.camera')!;

    expect(button.getAttribute('aria-label')).toBe('Ampliar la cámara Lasarte, a 1,7 km');
    expect(button.querySelector('img')?.getAttribute('src')).toMatch(
      /^\/api\/v1\/cameras\/1%3A76\/image\?t=\d+$/,
    );

    button.click();
    expect(opened).toEqual(['1:76']);
  });
});

function accident(road: string | null): Incident {
  return {
    type: 'Feature',
    id: 'GUID_1',
    geometry: null,
    properties: {
      type: 'ACCIDENT',
      detail: 'accident',
      road,
      kmFrom: 30,
      kmTo: null,
      direction: null,
      travelDirection: 'UNKNOWN',
      municipality: null,
      province: null,
      trafficImpact: null,
      validFrom: '2026-12-13T08:00:00Z',
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-13T08:00:00Z',
      lastSeenAt: '2026-12-13T09:00:00Z',
      clearedAt: null,
      position: null,
    },
  };
}

function camera(name: string): FeatureCameraProperties {
  return {
    type: 'Feature',
    id: '1:76',
    geometry: { type: 'Point', coordinates: [-2.02, 43.27] },
    properties: {
      name,
      road: 'N-1',
      km: 451.5,
      address: null,
      sourceId: '1',
      imageAt: null,
      updatedAt: '2026-12-13T08:00:00Z',
    },
  };
}

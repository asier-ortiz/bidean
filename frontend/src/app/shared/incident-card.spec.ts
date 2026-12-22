import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FeatureCameraProperties, TypicalDuration } from '../api/models';
import { Incident } from '../core/incidents';
import { NearCamera } from '../core/nearby';
import { Now } from '../core/now';
import { TypicalDurations } from '../core/typical-durations';
import { IncidentCard } from './incident-card';

describe('IncidentCard', () => {
  const measured = signal(new Map<string, TypicalDuration>());
  // Twenty minutes after the accident of these tests began.
  const now = signal(Date.parse('2026-12-13T08:20:00Z'));

  beforeEach(() => {
    measured.set(new Map());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TypicalDurations, useValue: { byType: measured } },
        { provide: Now, useValue: { value: now } },
      ],
    });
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

  it('lets go of the focus when pressed again, or by its cross', async () => {
    const { card } = await create(accident('AP-68'), { showRoad: false, focused: true });
    const [title, cross] = card.querySelectorAll('a');

    // Both lead to the road's page with no incident named, which is what takes the focus away.
    expect(title.getAttribute('href')).toBe('/carretera/ap-68');
    expect(cross.getAttribute('href')).toBe('/carretera/ap-68');
    expect(cross.getAttribute('aria-label')).toBe('Quitar la selección');
  });

  it('offers the way to the map where the page says it lies under the list', async () => {
    const placed: Incident = {
      ...accident('AP-68'),
      geometry: { type: 'Point', coordinates: [-2.8997, 43.0085] },
    };
    const { fixture, card } = await create(placed, { showRoad: false, focused: true });
    expect(card.querySelector('.to-map')).toBeNull();

    fixture.componentRef.setInput('mapBelow', true);
    const asked = vi.fn();
    fixture.componentInstance.mapRequested.subscribe(asked);
    await fixture.whenStable();
    const toMap = card.querySelector('.to-map') as HTMLButtonElement;
    expect(toMap.textContent).toContain('Ver en el mapa');
    toMap.click();
    expect(asked).toHaveBeenCalledOnce();

    // An incident the feed gives no coordinates is not on the map: nothing to show there.
    fixture.componentRef.setInput('incident', accident('AP-68'));
    await fixture.whenStable();
    expect(card.querySelector('.to-map')).toBeNull();
  });

  it('says when it is on the slip roads of a junction rather than on the road', async () => {
    const onTheRoad = accident('AP-68');
    const { card } = await create({
      ...onTheRoad,
      properties: { ...onTheRoad.properties, junction: true },
    });

    expect(card.querySelector('a')!.textContent).toMatch(/Accidente\s*AP-68\s*enlace del km 30/);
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

    // Named by what is written in it, which is what a voice command would say.
    expect(button.hasAttribute('aria-label')).toBe(false);
    expect(button.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Cámara más cercana: Lasarte a 1,7 km . Ampliar',
    );
    expect(button.querySelector('img')?.getAttribute('src')).toMatch(
      /^\/api\/v1\/cameras\/1%3A76\/image\?t=\d+$/,
    );

    button.click();
    expect(opened).toEqual(['1:76']);
  });

  it('shares the incident itself from its road’s page, with what to know about it', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const congested = accident('AP-68');
    congested.properties.municipality = 'ZUIA';
    congested.properties.trafficImpact = 'congested';

    // Not among the cards of a list: there the card opens the incident, where it can be shared.
    const listed = await create(congested);
    expect(listed.card.querySelector('bd-share-button')).toBeNull();

    const { fixture, card } = await create(congested, { showRoad: false, focused: true });
    const button = card.querySelector<HTMLButtonElement>('bd-share-button button')!;
    expect(button.getAttribute('aria-label')).toBe('Compartir esta incidencia');
    button.click();
    await fixture.whenStable();

    // The time by the clock, in the Basque Country: the message is read later.
    expect(share).toHaveBeenCalledWith({
      title: 'Accidente en la AP-68',
      text: 'Accidente en la AP-68 · km 30 · Zuia · Retenciones · Inicio: 09:00',
      url: `${location.href.split('#')[0]}#incident-GUID_1`,
    });
    delete (navigator as { share?: unknown }).share;
  });

  it('says how long its kind usually stays published, and what that measures', async () => {
    measured.set(new Map([['ACCIDENT', { type: 'ACCIDENT', incidents: 155, medianMinutes: 72 }]]));
    const { fixture, card } = await create(accident('AP-68'));
    const outlook = () => card.querySelector('.outlook');

    expect(outlook()?.textContent?.trim()).toBe('Suelen seguir publicadas 1 h 10 min');
    expect(outlook()?.getAttribute('title')).toBe(
      'De 155 incidencias de este tipo, la mitad dejaron de publicarse antes de 1 h 12 min. Es cuándo las retira la fuente oficial, que no siempre es cuándo se despeja la vía.',
    );

    // Hours in, it says the same: when the late ones are withdrawn is the publisher's affair.
    now.set(Date.parse('2026-12-13T10:30:00Z'));
    await fixture.whenStable();
    expect(outlook()?.textContent?.trim()).toBe('Suelen seguir publicadas 1 h 10 min');
    now.set(Date.parse('2026-12-13T08:20:00Z'));
  });

  it('says an accident published for hours may already be over, and why', async () => {
    measured.set(new Map([['ACCIDENT', { type: 'ACCIDENT', incidents: 155, medianMinutes: 72 }]]));
    now.set(Date.parse('2026-12-13T12:30:00Z'));
    const { card } = await create(accident('AP-68'));

    expect(card.classList).toContain('lingering');
    expect(card.querySelector('.when')?.textContent).toContain('Puede que ya esté resuelta');
    expect(card.querySelector('.maybe-over')?.getAttribute('title')).toBe(
      'Lleva más de 4 h publicada, y la fuente oficial a veces retira tarde las que ya se han resuelto.',
    );
    // What its kind usually does says nothing more of this one.
    expect(card.querySelector('.outlook')).toBeNull();
    now.set(Date.parse('2026-12-13T08:20:00Z'));
  });

  it('says nothing about how long it will last without enough to go by', async () => {
    const { card } = await create(accident('AP-68'));
    expect(card.querySelector('.outlook')).toBeNull();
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
      junction: false,
      towns: [],
      provinces: [],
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

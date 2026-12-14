import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../api/api-configuration';
import { IncidentOpenedMessage } from '../api/models';
import { LiveUpdates } from '../core/live';
import { LiveNotices } from './live-notices';

describe('LiveNotices', () => {
  async function create() {
    TestBed.configureTestingModule({
      imports: [LiveNotices],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
    localStorage.setItem(
      'bidean.trips',
      JSON.stringify({
        version: 1,
        trips: [
          {
            id: 't',
            name: 'Casa → trabajo',
            legs: [{ road: 'AP-8', from: 70, to: 105, direction: 'INCREASING' }],
          },
        ],
      }),
    );
    const fixture = TestBed.createComponent(LiveNotices);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/incidents/active?includeUpcoming=true')
      .flush({ type: 'FeatureCollection', features: [] });
    await fixture.whenStable();
    const send = (message: Partial<IncidentOpenedMessage>) =>
      TestBed.inject(LiveUpdates)['messageSubject'].next({
        kind: 'incident-opened',
        id: 'GUID_1',
        type: 'ACCIDENT',
        road: 'AP-8',
        kmFrom: 82,
        kmTo: null,
        direction: null,
        travelDirection: 'UNKNOWN',
        validFrom: new Date().toISOString(),
        ...message,
      });
    const notices = async () => {
      await fixture.whenStable();
      return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.notice')].map((notice) =>
        notice.textContent?.trim(),
      );
    };
    return { send, notices };
  }

  it('announces an accident on a saved trip', async () => {
    const { send, notices } = await create();

    send({});

    expect(await notices()).toEqual(['Accidente en AP-8 km 82 · Casa → trabajo']);
  });

  it('stays quiet about what is off the trip or its way, roadworks, old news and announcements', async () => {
    const { send, notices } = await create();

    send({ kmFrom: 20 });
    send({ travelDirection: 'DECREASING' });
    send({ type: 'ROADWORKS' });
    send({ validFrom: new Date(Date.now() - 3 * 3600_000).toISOString() });
    send({ type: 'EVENT', validFrom: new Date(Date.now() + 7 * 86400_000).toISOString() });

    expect(await notices()).toEqual([]);
  });
});

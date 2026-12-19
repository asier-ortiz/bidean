import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../api/api-configuration';
import { IncidentOpenedMessage } from '../api/models';
import { Confirmations } from '../core/confirmations';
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
    // The AP-8 followed one way, towards its higher kilometres.
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({ version: 2, roads: [{ road: 'AP-8', way: 'INCREASING' }] }),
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
        junction: false,
        direction: null,
        travelDirection: 'UNKNOWN',
        validFrom: new Date().toISOString(),
        trafficImpact: null,
        ...message,
      });
    const notices = async () => {
      await fixture.whenStable();
      return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.notice')].map((notice) =>
        notice.textContent?.trim(),
      );
    };
    return { fixture, send, notices };
  }

  it('announces an accident on a followed road', async () => {
    const { send, notices } = await create();

    send({});

    expect(await notices()).toEqual(['Accidente en AP-8 km 82']);
  });

  it('stays quiet about other roads, the other way, roadworks, old news and announcements', async () => {
    const { send, notices } = await create();

    send({ road: 'A-8' });
    send({ travelDirection: 'DECREASING' });
    send({ type: 'ROADWORKS' });
    send({ validFrom: new Date(Date.now() - 3 * 3600_000).toISOString() });
    send({ type: 'EVENT', validFrom: new Date(Date.now() + 7 * 86400_000).toISOString() });

    expect(await notices()).toEqual([]);
  });

  it('announces roadworks that close a followed road', async () => {
    const { send, notices } = await create();

    send({ type: 'ROADWORKS', kmFrom: 82, kmTo: 84, trafficImpact: 'impossible' });

    expect(await notices()).toEqual(['Paso cortado en AP-8 km 82–84 (obras)']);
  });

  it('says back what the visitor has just done, the last thing only, beside the news', async () => {
    const { fixture, send, notices } = await create();
    const confirmations = TestBed.inject(Confirmations);
    const undone = vi.fn();

    send({});
    confirmations.say({
      text: 'Sigues la A-8',
      action: { label: 'Ver tus carreteras', path: '/' },
    });
    confirmations.say({ text: 'Ya no sigues la A-8', action: { label: 'Deshacer', run: undone } });

    expect(await notices()).toEqual(['Accidente en AP-8 km 82', 'Ya no sigues la A-8Deshacer']);
    const undo = (fixture.nativeElement as HTMLElement).querySelector(
      '.notice.done button.act',
    ) as HTMLButtonElement;
    undo.click();
    expect(undone).toHaveBeenCalledOnce();
    expect(await notices()).toEqual(['Accidente en AP-8 km 82']);
  });

  it('takes a closed slip road for what it is: works on a junction, with the road open', async () => {
    const { send, notices } = await create();

    send({ type: 'ROADWORKS', kmFrom: 82, junction: true, trafficImpact: 'impossible' });
    expect(await notices()).toEqual([]);

    // An accident there is news, and says where it is.
    send({ id: 'GUID_2', kmFrom: 82, junction: true });
    expect(await notices()).toEqual(['Accidente en AP-8 enlace del km 82']);
  });
});

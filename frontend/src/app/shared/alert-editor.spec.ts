import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertsAvailability, DEFAULT_ALERT, RoadAlerts } from '../core/alerts';
import { FollowedRoads } from '../core/followed-roads';
import { AlertSchedule } from '../core/legs';
import { AlertEditor } from './alert-editor';

describe('AlertEditor', () => {
  const availability = signal<AlertsAvailability>('available');
  const alerts = {
    availability,
    busy: signal(false),
    prepare: vi.fn(),
    setRoads: vi.fn(),
    test: vi.fn(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    availability.set('available');
    TestBed.configureTestingModule({ providers: [{ provide: RoadAlerts, useValue: alerts }] });
    // Saved as the real service saves them: in the followed roads' own schedule.
    alerts.setRoads.mockImplementation(async (alert: AlertSchedule | null) =>
      TestBed.inject(FollowedRoads).setAlert(alert ?? undefined),
    );
    alerts.test.mockResolvedValue(undefined);
  });

  async function create() {
    const fixture = TestBed.createComponent(AlertEditor);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      element,
      button: (text: string) =>
        [...element.querySelectorAll('button')].find((button) =>
          button.textContent?.includes(text),
        ),
      status: () => element.querySelector('.status')?.textContent?.replace(/\s+/g, ' ').trim(),
    };
  }

  it('sends a notification by itself the first time they are turned on', async () => {
    const { fixture, button, status } = await create();

    button('Activar notificaciones')!.click();
    await fixture.whenStable();

    // The weekday mornings it proposes, as nothing else was chosen.
    expect(alerts.setRoads).toHaveBeenCalledWith(DEFAULT_ALERT);
    expect(alerts.test).toHaveBeenCalledTimes(1);
    expect(status()).toBe(
      'Notificaciones activadas. Te hemos enviado una de prueba: debería llegarte en unos segundos.',
    );
    // On, the button saves them from now on, and one can be asked for at any time.
    expect(button('Guardar notificaciones')).toBeDefined();
    expect(button('Enviar una de prueba')).toBeDefined();
  });

  it('saves a change to them without sending another', async () => {
    TestBed.inject(FollowedRoads).setAlert(DEFAULT_ALERT);
    const { fixture, element, button, status } = await create();

    // Saturdays too.
    [...element.querySelectorAll<HTMLButtonElement>('.days button')][5].click();
    await fixture.whenStable();
    button('Guardar notificaciones')!.click();
    await fixture.whenStable();

    expect(alerts.setRoads).toHaveBeenCalledWith({ ...DEFAULT_ALERT, days: [1, 2, 3, 4, 5, 6] });
    expect(alerts.test).not.toHaveBeenCalled();
    expect(status()).toBe('Notificaciones guardadas.');
  });

  it('says they are saved, which they are, when the first one could not be sent', async () => {
    alerts.test.mockRejectedValue(new Error('502'));
    const { fixture, button, status } = await create();

    button('Activar notificaciones')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(FollowedRoads).alert()).toEqual(DEFAULT_ALERT);
    expect(status()).toBe('Notificaciones guardadas.');
  });

  it('sends none when they could not be turned on', async () => {
    alerts.setRoads.mockRejectedValue(new Error('Permission denied'));
    const { fixture, button, status } = await create();

    button('Activar notificaciones')!.click();
    await fixture.whenStable();

    expect(alerts.test).not.toHaveBeenCalled();
    expect(status()).toContain('No se han podido guardar las notificaciones.');
  });

  it('says what to do on an iPhone that shows the web in its browser', async () => {
    availability.set('install');
    const { element, button } = await create();

    expect(element.textContent).toContain('las notificaciones solo llegan a la web instalada');
    expect(button('Activar notificaciones')).toBeUndefined();
  });

  it('says so where the browser cannot take them, or has been told not to', async () => {
    availability.set('unsupported');
    expect((await create()).element.textContent).toContain(
      'Este navegador no puede recibir notificaciones de Bidean.',
    );

    availability.set('blocked');
    expect((await create()).element.textContent).toContain(
      'Has bloqueado las notificaciones de Bidean.',
    );
  });

  it('closes at its own button', async () => {
    const { fixture, element } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    element.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')!.click();

    expect(closed).toHaveBeenCalledTimes(1);
  });
});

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

  it('says nothing until it knows whether the first one went, and then says it once', async () => {
    let sent!: () => void;
    alerts.test.mockReturnValue(new Promise<void>((resolve) => (sent = resolve)));
    const { fixture, button, status } = await create();

    button('Activar notificaciones')!.click();
    await fixture.whenStable();

    // Saved, and the first one on its way: "saved" would be said only to be taken back at once.
    expect(TestBed.inject(FollowedRoads).alert()).toEqual(DEFAULT_ALERT);
    expect(alerts.test).toHaveBeenCalledTimes(1);
    expect(status()).toBeUndefined();

    sent();
    // What waited for it goes on in a turn of its own, and is drawn after it.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(status()).toContain('Notificaciones activadas.');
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

  it('adds the way back with the evening it proposes, and the other way of what is followed one way', async () => {
    TestBed.inject(FollowedRoads).follow('AP-68', 'DECREASING');
    const { fixture, element, button } = await create();
    const checks = () => [...element.querySelectorAll<HTMLLabelElement>('label.check')];
    const legends = () =>
      [...element.querySelectorAll('.hours legend')].map((legend) => legend.textContent?.trim());

    // One pair of hours, named as what they are.
    expect(legends()).toEqual(['Horas']);
    expect(checks().map((check) => check.textContent?.trim())).toEqual([
      'Avisar también a la vuelta',
      'Avisar también cuando se despeje',
    ]);

    checks()[0].querySelector('input')!.click();
    await fixture.whenStable();

    // Two pairs now, each named after its way, and the way back in the evening.
    expect(legends()).toEqual(['Ida', 'Vuelta']);
    const hours = [...element.querySelectorAll<HTMLInputElement>('.hours input')].map(
      (input) => input.value,
    );
    expect(hours).toEqual(['07:00', '09:30', '17:00', '19:30']);
    const reversed = checks().find((check) => check.textContent?.includes('sentido contrario'));
    expect(reversed?.querySelector('input')?.checked).toBe(true);

    button('Activar notificaciones')!.click();
    await fixture.whenStable();

    expect(alerts.setRoads).toHaveBeenCalledWith({
      ...DEFAULT_ALERT,
      back: { from: '17:00', to: '19:30', reversed: true },
    });
  });

  it('does not ask which way to watch on the way back where every road is followed both ways', async () => {
    TestBed.inject(FollowedRoads).follow('AP-68');
    const { fixture, element } = await create();

    element.querySelector<HTMLInputElement>('label.check input')!.click();
    await fixture.whenStable();

    expect(element.textContent).toContain('Vuelta');
    expect(element.textContent).not.toContain('sentido contrario');
  });

  it('shows the way back that was saved, and takes it away when asked to', async () => {
    TestBed.inject(FollowedRoads).setAlert({
      ...DEFAULT_ALERT,
      back: { from: '16:00', to: '18:15', reversed: false },
    });
    const { fixture, element, button, status } = await create();

    const hours = [...element.querySelectorAll<HTMLInputElement>('.hours input')].map(
      (input) => input.value,
    );
    expect(hours).toEqual(['07:00', '09:30', '16:00', '18:15']);

    element.querySelector<HTMLInputElement>('label.check input')!.click();
    await fixture.whenStable();
    button('Guardar notificaciones')!.click();
    await fixture.whenStable();

    expect(alerts.setRoads).toHaveBeenCalledWith(DEFAULT_ALERT);
    expect(TestBed.inject(FollowedRoads).alert()?.back).toBeUndefined();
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

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertSettings } from '../core/alert-settings';
import { RoadAlerts } from '../core/alerts';
import { AlertDialog } from './alert-dialog';

describe('AlertDialog', () => {
  const alerts = {
    availability: signal('available' as const),
    busy: signal(false),
    prepare: vi.fn(),
    setRoads: vi.fn(),
    test: vi.fn(),
  };

  beforeAll(() => {
    // jsdom draws no dialog: enough of one here to tell that it was opened and closed, and that a
    // close, whoever asks for it, is told as the browser tells it.
    const dialog = HTMLDialogElement.prototype;
    dialog.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialog.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: RoadAlerts, useValue: alerts }] });
  });

  async function create() {
    const fixture = TestBed.createComponent(AlertDialog);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      dialog: element.querySelector('dialog')!,
      settings: TestBed.inject(AlertSettings),
    };
  }

  it('is closed and empty until the settings are asked for', async () => {
    const { dialog } = await create();

    expect(dialog.hasAttribute('open')).toBe(false);
    expect(dialog.querySelector('bd-alert-editor')).toBeNull();
  });

  it('opens with the settings in it, named after their heading', async () => {
    const { fixture, dialog, settings } = await create();

    settings.show();
    await fixture.whenStable();

    expect(dialog.hasAttribute('open')).toBe(true);
    const heading = dialog.querySelector('h2');
    expect(heading?.textContent?.trim()).toBe('Notificaciones en este dispositivo');
    expect(dialog.getAttribute('aria-labelledby')).toBe(heading?.id);
  });

  it('closes at the settings’ own button', async () => {
    const { fixture, dialog, settings } = await create();
    settings.show();
    await fixture.whenStable();

    dialog.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]')!.click();
    await fixture.whenStable();

    expect(settings.open()).toBe(false);
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(dialog.querySelector('bd-alert-editor')).toBeNull();
  });

  it('closes at a press outside the settings, and not at one inside', async () => {
    const { fixture, dialog, settings } = await create();
    settings.show();
    await fixture.whenStable();

    dialog.querySelector('h2')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(settings.open()).toBe(true);

    // The backdrop is the dialog itself.
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(settings.open()).toBe(false);
    expect(dialog.hasAttribute('open')).toBe(false);
  });

  it('knows that it has closed when the browser closes it, at Escape', async () => {
    const { fixture, dialog, settings } = await create();
    settings.show();
    await fixture.whenStable();

    dialog.close();
    await fixture.whenStable();

    expect(settings.open()).toBe(false);
  });

  it('opens again as it stood, after being closed', async () => {
    const { fixture, dialog, settings } = await create();
    settings.show();
    await fixture.whenStable();
    settings.hide();
    await fixture.whenStable();

    settings.show();
    await fixture.whenStable();

    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('bd-alert-editor')).not.toBeNull();
  });
});

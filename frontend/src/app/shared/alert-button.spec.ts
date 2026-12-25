import { TestBed } from '@angular/core/testing';
import { AlertSettings } from '../core/alert-settings';
import { FollowedRoads } from '../core/followed-roads';
import { AlertButton } from './alert-button';

describe('AlertButton', () => {
  const weekdays = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };

  beforeEach(() => {
    localStorage.clear();
  });

  async function create(compact = false) {
    const fixture = TestBed.createComponent(AlertButton);
    fixture.componentRef.setInput('compact', compact);
    TestBed.inject(FollowedRoads).loaded.set(true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, button: () => element.querySelector('button') };
  }

  it('offers the notifications while they are off, and opens their settings', async () => {
    const { button } = await create();

    expect(button()?.textContent?.trim()).toBe('Activar notificaciones');
    expect(button()?.getAttribute('aria-haspopup')).toBe('dialog');

    const settings = TestBed.inject(AlertSettings);
    expect(settings.open()).toBe(false);
    button()!.click();
    expect(settings.open()).toBe(true);
  });

  it('says when they come once they are on', async () => {
    TestBed.inject(FollowedRoads).setAlert(weekdays);
    const { button } = await create();

    expect(button()?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Notificaciones: lun–vie 07:00–09:30',
    );
    // Its words name it: no other name is given to a screen reader.
    expect(button()?.getAttribute('aria-label')).toBeNull();

    button()!.click();
    expect(TestBed.inject(AlertSettings).open()).toBe(true);
  });

  it('says the hours of the way back too', async () => {
    TestBed.inject(FollowedRoads).setAlert({
      ...weekdays,
      back: { from: '17:00', to: '19:30', reversed: true },
    });
    const { button } = await create();

    expect(button()?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Notificaciones: lun–vie 07:00–09:30 y 17:00–19:30',
    );
    // Each pair of hours is a part of its own, which may go under the other.
    expect(
      [...button()!.querySelectorAll('.hours > span')].map((part) => part.textContent?.trim()),
    ).toEqual(['lun–vie 07:00–09:30', 'y 17:00–19:30']);
  });

  it('is the bell alone where the hours would not fit, named for whoever cannot see them', async () => {
    TestBed.inject(FollowedRoads).setAlert(weekdays);
    const { button } = await create(true);

    expect(button()?.textContent?.trim()).toBe('');
    expect(button()?.getAttribute('aria-label')).toBe('Notificaciones: lun–vie 07:00–09:30');
  });

  it('still offers them in words where it is the bell alone once they are on', async () => {
    const { button } = await create(true);

    expect(button()?.textContent?.trim()).toBe('Activar notificaciones');
  });

  it('waits for the stored roads to be read: before that it cannot know whether they are on', async () => {
    const { fixture, button } = await create();
    TestBed.inject(FollowedRoads).loaded.set(false);
    await fixture.whenStable();

    expect(button()).toBeNull();
  });
});

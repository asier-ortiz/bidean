import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../api/api-configuration';
import { AlertSettings } from '../core/alert-settings';
import { Confirmation, Confirmations } from '../core/confirmations';
import { FollowedRoads, MAX_FOLLOWED } from '../core/followed-roads';
import { FollowButton } from './follow-button';

describe('FollowButton', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: SwPush, useValue: { isEnabled: false } },
      ],
    });
  });

  async function create(compact = false) {
    const fixture = TestBed.createComponent(FollowButton);
    fixture.componentRef.setInput('road', 'BI-631');
    fixture.componentRef.setInput('compact', compact);
    await fixture.whenStable();
    return { fixture, button: (fixture.nativeElement as HTMLElement).querySelector('button')! };
  }

  it('waits for the stored roads before it can be pressed', async () => {
    const { fixture, button } = await create();
    TestBed.inject(FollowedRoads).loaded.set(false);
    await fixture.whenStable();

    expect(button.disabled).toBe(true);
  });

  /** What the button last said back, as the floating notices would show it. */
  function said() {
    const all: Confirmation[] = [];
    TestBed.inject(Confirmations).said.subscribe((confirmation) => all.push(confirmation));
    return all;
  }

  const buttons = (fixture: { nativeElement: unknown }) => [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll('button'),
  ];

  it('follows the road at one tap, and offers its notifications while they are off', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const confirmations = said();
    const { fixture, button } = await create();

    button.click();
    await fixture.whenStable();

    expect(TestBed.inject(FollowedRoads).list()).toEqual([{ road: 'BI-631' }]);
    const [opener] = buttons(fixture);
    expect(opener.textContent).toContain('Siguiendo');
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    expect(confirmations.map((confirmation) => confirmation.text)).toEqual(['Sigues la BI-631']);
    expect(confirmations[0].action?.label).toBe('Activar notificaciones');
    expect(confirmations[0].action?.path).toBeUndefined();

    // Taken up, the offer opens their settings over the page the road was followed on.
    const settings = TestBed.inject(AlertSettings);
    expect(settings.open()).toBe(false);
    confirmations[0].action!.run!();
    expect(settings.open()).toBe(true);
  });

  it('says where the road shows once its notifications are on', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    followed.setAlert({ days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true });
    const confirmations = said();
    const { fixture, button } = await create();

    button.click();
    await fixture.whenStable();

    // The road has joined them: nothing is left to offer but the list it is in.
    expect(confirmations).toEqual([
      {
        icon: 'star-filled',
        text: 'Sigues la BI-631',
        action: { label: 'Ver tus carreteras', path: '/' },
      },
    ]);
  });

  it('keeps the keyboard on the button that takes the place of the one pressed', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { fixture, button } = await create();
    button.focus();
    expect(document.activeElement).toBe(button);

    button.click();
    await fixture.whenStable();

    // "Seguir" has gone and "Siguiendo" stands in its place: the focus is on it, not on nothing.
    const [opener] = buttons(fixture);
    expect(opener).not.toBe(button);
    expect(opener.textContent).toContain('Siguiendo');
    expect(document.activeElement).toBe(opener);
  });

  it('does not take the focus from elsewhere when it is pressed without holding it', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { fixture, button } = await create();

    // A click that leaves the focus where it was, as Safari's does.
    button.click();
    await fixture.whenStable();

    expect(buttons(fixture)[0].textContent).toContain('Siguiendo');
    expect(document.activeElement).toBe(document.body);
  });

  it('stops following from the list under the button, which can be undone', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    followed.follow('AP-8');
    followed.follow('BI-631', 'DECREASING');
    followed.follow('N-1');
    const confirmations = said();
    const { fixture } = await create();

    // The first tap only opens what can be done.
    buttons(fixture)[0].click();
    await fixture.whenStable();
    expect(followed.isFollowed('BI-631')).toBe(true);
    const stop = buttons(fixture).find((button) => button.textContent?.includes('Dejar de seguir'));

    stop!.click();
    await fixture.whenStable();
    expect(followed.list().map((road) => road.road)).toEqual(['AP-8', 'N-1']);
    expect(buttons(fixture).map((button) => button.textContent?.trim())).toEqual(['Seguir']);
    expect(confirmations[0].text).toBe('Ya no sigues la BI-631');
    expect(confirmations[0].action?.label).toBe('Deshacer');

    // Undone, it is back where it was and in the way it was followed.
    confirmations[0].action!.run!();
    await fixture.whenStable();
    expect(followed.list()).toEqual([
      { road: 'AP-8' },
      { road: 'BI-631', way: 'DECREASING' },
      { road: 'N-1' },
    ]);
  });

  it('follows a followed road one way, named after the town at its end, and says so', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { fixture, button } = await create();
    fixture.componentRef.setInput('towns', ['Bilbao', 'Mungia', 'Bermeo']);
    button.click();
    await fixture.whenStable();
    const confirmations = said();

    buttons(fixture)[0].click();
    await fixture.whenStable();
    const ways = buttons(fixture).filter((option) => option.hasAttribute('aria-pressed'));
    expect(ways.map((option) => option.textContent?.trim())).toEqual([
      'Los dos sentidos',
      'Hacia Bermeo',
      'Hacia Bilbao',
    ]);
    expect(ways.map((option) => option.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
    ]);

    ways[2].click();
    await fixture.whenStable();
    expect(TestBed.inject(FollowedRoads).wayOf('BI-631')).toBe('DECREASING');
    // The button says the way, the list has closed, and the change is said back.
    expect(
      buttons(fixture).map((option) => option.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Siguiendo · Hacia Bilbao']);
    expect(confirmations.map((confirmation) => confirmation.text)).toEqual([
      'Sigues la BI-631 · Hacia Bilbao',
    ]);

    // Both ways again.
    buttons(fixture)[0].click();
    await fixture.whenStable();
    buttons(fixture)[1].click();
    await fixture.whenStable();
    expect(TestBed.inject(FollowedRoads).wayOf('BI-631')).toBeUndefined();
    expect(confirmations.at(-1)?.text).toBe('Sigues la BI-631 · Los dos sentidos');
  });

  it('says the stretch a road is followed along, and follows the whole of it from the list', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    // As a drive towards Bilbao leaves it followed.
    followed.follow('BI-631', 'DECREASING', { from: 12.4, to: 3 });
    const { fixture } = await create();
    fixture.componentRef.setInput('towns', ['Bilbao', 'Mungia', 'Bermeo']);
    await fixture.whenStable();
    const confirmations = said();

    expect(
      buttons(fixture).map((option) => option.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Siguiendo · Hacia Bilbao · km 3–12,4']);

    buttons(fixture)[0].click();
    await fixture.whenStable();
    const menu = (fixture.nativeElement as HTMLElement).querySelector('.menu')!;
    expect(menu.querySelector('.stretch')?.textContent?.trim()).toBe('km 3–12,4');
    const whole = buttons(fixture).find(
      (option) => option.textContent?.trim() === 'Seguir toda la carretera',
    )!;

    whole.click();
    await fixture.whenStable();
    // The whole road now, in the way it had; and nothing is left to let go of.
    expect(followed.list()).toEqual([{ road: 'BI-631', way: 'DECREASING' }]);
    expect(confirmations.at(-1)?.text).toBe('Sigues toda la BI-631');
    expect(
      buttons(fixture).map((option) => option.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Siguiendo · Hacia Bilbao']);
    buttons(fixture)[0].click();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.stretch')).toBeNull();
  });

  it('closes the list at Escape or at a press elsewhere', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    followed.follow('BI-631');
    const { fixture } = await create();
    const host = fixture.nativeElement as HTMLElement;

    buttons(fixture)[0].click();
    await fixture.whenStable();
    expect(host.querySelector('.menu')).not.toBeNull();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(host.querySelector('.menu')).toBeNull();

    buttons(fixture)[0].click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(host.querySelector('.menu')).toBeNull();
    expect(followed.isFollowed('BI-631')).toBe(true);
  });

  it('closes the list at Escape wherever the focus is, and takes it back unless it has moved on', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    followed.follow('BI-631');
    const { fixture } = await create();
    const host = fixture.nativeElement as HTMLElement;
    const escape = () =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );

    // A click that leaves the focus on no button, as Safari's does: the key is pressed on the page.
    buttons(fixture)[0].click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(document.body);
    escape();
    await fixture.whenStable();
    expect(host.querySelector('.menu')).toBeNull();
    expect(document.activeElement).toBe(buttons(fixture)[0]);

    // The focus gone on to something else, with the list left open: it closes and stays there.
    const elsewhere = document.createElement('input');
    document.body.append(elsewhere);
    buttons(fixture)[0].click();
    await fixture.whenStable();
    elsewhere.focus();
    escape();
    await fixture.whenStable();
    expect(host.querySelector('.menu')).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it('says so when there is no room to follow one road more', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    for (let road = 1; road <= MAX_FOLLOWED; road++) {
      followed.follow(`BI-${road}`);
    }
    const confirmations = said();
    const { fixture, button } = await create();

    button.click();
    await fixture.whenStable();

    expect(followed.isFollowed('BI-631')).toBe(false);
    expect(confirmations[0].text).toContain(`Ya sigues ${MAX_FOLLOWED} carreteras`);
  });

  it('follows and unfollows at one tap where it is only a star', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.loaded.set(true);
    const confirmations = said();
    const { fixture, button } = await create(true);

    button.click();
    await fixture.whenStable();
    expect(followed.isFollowed('BI-631')).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');

    button.click();
    await fixture.whenStable();
    expect(followed.isFollowed('BI-631')).toBe(false);
    expect(confirmations.map((confirmation) => confirmation.text)).toEqual([
      'Sigues la BI-631',
      'Ya no sigues la BI-631',
    ]);
  });

  it('names the road for screen readers when it shows only the star', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { button } = await create(true);

    expect(button.getAttribute('aria-label')).toBe('Seguir la BI-631');
    expect(button.textContent?.trim()).toBe('');
  });
});

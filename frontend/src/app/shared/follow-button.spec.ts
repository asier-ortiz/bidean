import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../api/api-configuration';
import { FollowedRoads } from '../core/followed-roads';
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

  it('follows the road, then unfollows it', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { fixture, button } = await create();

    button.click();
    await fixture.whenStable();
    expect(TestBed.inject(FollowedRoads).list()).toEqual([{ road: 'BI-631' }]);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.textContent).toContain('Siguiendo');

    button.click();
    await fixture.whenStable();
    expect(TestBed.inject(FollowedRoads).list()).toEqual([]);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('follows a followed road one way, named after the town at its end', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { fixture, button } = await create();
    fixture.componentRef.setInput('towns', ['Bilbao', 'Mungia', 'Bermeo']);
    button.click();
    await fixture.whenStable();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;

    expect([...select.options].map((option) => option.textContent?.trim())).toEqual([
      'Los dos sentidos',
      'Hacia Bermeo',
      'Hacia Bilbao',
    ]);
    select.value = 'DECREASING';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(TestBed.inject(FollowedRoads).wayOf('BI-631')).toBe('DECREASING');
  });

  it('names the road for screen readers when it shows only the star', async () => {
    TestBed.inject(FollowedRoads).loaded.set(true);
    const { button } = await create(true);

    expect(button.getAttribute('aria-label')).toBe('Seguir la BI-631');
    expect(button.textContent?.trim()).toBe('');
  });
});

import { TestBed } from '@angular/core/testing';
import { TrafficLink } from './traffic-link';

describe('TrafficLink', () => {
  async function create(bounds: unknown) {
    TestBed.configureTestingModule({ imports: [TrafficLink] });
    const fixture = TestBed.createComponent(TrafficLink);
    fixture.componentRef.setInput('bounds', bounds);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('a');
  }

  it('leads to Google Maps over the place, in another tab, and says so', async () => {
    const link = await create({ minLon: -3.0, minLat: 43.21, maxLon: -2.88, maxLat: 43.3 });

    expect(link?.getAttribute('href')).toBe(
      'https://www.google.com/maps/@?api=1&map_action=map&center=43.25500%2C-2.94000&zoom=12&layer=traffic',
    );
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener');
    expect(link?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Ver el tráfico en Google Maps (se abre en otra pestaña)',
    );
  });

  it('is not there while the place is not known', async () => {
    expect(await create(undefined)).toBeNull();
    TestBed.resetTestingModule();
    expect(await create(null)).toBeNull();
  });
});

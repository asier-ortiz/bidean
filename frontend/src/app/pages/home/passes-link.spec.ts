import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PassesLink } from './passes-link';

describe('PassesLink', () => {
  async function create(total: number, restricted: number) {
    TestBed.configureTestingModule({ imports: [PassesLink], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PassesLink);
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('restricted', restricted);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('a')!;
  }

  it('says that every pass is open, and leads to the page of them all', async () => {
    const link = await create(84, 0);

    expect(link.textContent?.trim()).toBe('Puertos de montaña: los 84, abiertos');
    expect(link.getAttribute('href')).toBe('/puertos');
  });

  it('counts the passes that ask something of a driver, one or several', async () => {
    expect((await create(84, 1)).textContent?.trim()).toBe(
      'Puertos de montaña: uno pide precaución o cadenas, o está cerrado',
    );
    TestBed.resetTestingModule();
    expect((await create(84, 3)).textContent?.trim()).toBe(
      'Puertos de montaña: 3 piden precaución o cadenas, o están cerrados',
    );
  });
});

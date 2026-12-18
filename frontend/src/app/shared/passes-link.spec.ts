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

    expect(link.textContent?.trim()).toBe('Puertos de montaña: todos abiertos (84)');
    expect(link.getAttribute('href')).toBe('/puertos');
  });

  it('lands on a province’s passes when it is that province’s', async () => {
    TestBed.configureTestingModule({ imports: [PassesLink], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PassesLink);
    fixture.componentRef.setInput('total', 39);
    fixture.componentRef.setInput('restricted', 0);
    fixture.componentRef.setInput('fragment', 'province-BIZKAIA');
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('a')?.getAttribute('href')).toBe(
      '/puertos#province-BIZKAIA',
    );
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

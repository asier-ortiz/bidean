import { TestBed } from '@angular/core/testing';
import { ShareButton } from './share-button';

describe('ShareButton', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function create() {
    const fixture = TestBed.createComponent(ShareButton);
    fixture.componentRef.setInput('title', 'AP-68 ahora');
    fixture.componentRef.setInput('text', 'Estado de la AP-68 ahora');
    await fixture.whenStable();
    return fixture;
  }

  it("opens the phone's share sheet with the page's address", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const fixture = await create();

    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledWith({
      title: 'AP-68 ahora',
      text: 'Estado de la AP-68 ahora',
      url: location.href.split('#')[0],
    });
    delete (navigator as { share?: unknown }).share;
  });

  it('copies the address where there is no share sheet, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fixture = await create();

    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(writeText).toHaveBeenCalledWith(location.href.split('#')[0]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enlace copiado');
  });
});

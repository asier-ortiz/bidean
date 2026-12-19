import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MountainPass } from '../api/models';
import { PassList } from './pass-list';

describe('PassList', () => {
  async function create(passes: MountainPass[], compact = false) {
    TestBed.configureTestingModule({ imports: [PassList], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PassList);
    fixture.componentRef.setInput('passes', passes);
    fixture.componentRef.setInput('compact', compact);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

  it('carries what each pass asks on a plate of its colour, and says it once', async () => {
    const list = await create([
      pass('Azazeta', 'CLOSED', 'CLOSED', 'CLOSED'),
      pass('Herrera', 'CAUTION', 'CAUTION', 'CAUTION'),
    ]);
    const cards = [...list.querySelectorAll('li')];

    expect(cards.map((card) => text(card.querySelector('.plate')))).toEqual([
      'Cerrado',
      'Precaución',
    ]);
    expect(cards.map((card) => card.className)).toEqual(['level-severe', 'level-caution']);
    // The plate has said it: no line under the name repeats it.
    expect(cards[0].querySelector('.state')).toBeNull();
  });

  it('says what each kind of vehicle is asked under a plate with the most any is', async () => {
    const list = await create([pass('Vitoria', 'CHAINS', 'CLOSED', 'CLOSED')]);
    const card = list.querySelector('li')!;

    expect(text(card.querySelector('.plate'))).toBe('Cerrado');
    expect(text(card.querySelector('.state'))).toBe(
      'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
    );
  });

  it('has no plates in the list of them all, where each row ends with its state', async () => {
    const list = await create([pass('Urkiola', 'OPEN', 'OPEN', 'OPEN')], true);

    expect(list.querySelector('.plate')).toBeNull();
    expect(text(list.querySelector('.state'))).toBe('Abierto');
  });
});

function pass(
  name: string,
  cars: MountainPass['cars'],
  lorries: MountainPass['cars'],
  articulated: MountainPass['cars'],
): MountainPass {
  return {
    id: name,
    name,
    road: 'A-132',
    direction: null,
    cars,
    lorries,
    articulated,
    level: 'Nivel',
    cause: null,
    reportedAt: '2026-12-19T08:00:00Z',
    longitude: null,
    latitude: null,
  } as unknown as MountainPass;
}

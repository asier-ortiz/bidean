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

  it('ends each row of the list of them all with its plate, a quiet one for an open pass', async () => {
    const list = await create(
      [pass('Urkiola', 'OPEN', 'OPEN', 'OPEN'), pass('Opakua', 'CHAINS', 'CLOSED', 'CLOSED')],
      true,
    );
    const rows = [...list.querySelectorAll('li')];

    expect(rows.map((row) => text(row.querySelector('.plate')))).toEqual(['Abierto', 'Cerrado']);
    expect(rows.map((row) => row.querySelector('.plate')!.className)).toEqual([
      'plate in-row quiet',
      'plate in-row',
    ]);
    // The plate has said it, and nothing at the start of a row says it again in colour alone.
    expect(rows[0].querySelector('.state')).toBeNull();
    expect(list.querySelector('bd-icon')).toBeNull();
    // What each kind of vehicle is asked goes under the name.
    expect(text(rows[1].querySelector('.meta'))).toBe(
      'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
    );
  });

  it('keeps the words of a state it has no plate for at the end of its row', async () => {
    const list = await create([pass('Orduña', 'UNKNOWN', 'UNKNOWN', 'UNKNOWN')], true);

    expect(list.querySelector('.plate')).toBeNull();
    expect(text(list.querySelector('.state'))).toBe('Nivel');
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

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { provideApiConfiguration } from '../api/api-configuration';
import { Place } from '../api/models';
import { PlacePicker } from './place-picker';

describe('PlacePicker', () => {
  const amurrio = place('amurrio', 'Amurrio', 'Amurrio', 'ARABA');
  const ibarraOfOrozko = place('ibarra-orozko', 'Ibarra', 'Orozko', 'BIZKAIA');
  const ibarra = place('ibarra', 'Ibarra', 'Ibarra', 'GIPUZKOA');

  let fixture: ComponentFixture<PlacePicker>;
  let http: HttpTestingController;
  let picked: (Place | null)[];

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [PlacePicker],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('')],
    });
    fixture = TestBed.createComponent(PlacePicker);
    fixture.componentRef.setInput('label', 'Desde');
    http = TestBed.inject(HttpTestingController);
    picked = [];
    fixture.componentInstance.picked.subscribe((place) => picked.push(place));
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  /** Types, and lets the pause after the last key go by. */
  function type(text: string): void {
    fixture.componentInstance['type'](text);
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    fixture.detectChanges();
  }

  function hint(): string | null {
    return (
      (fixture.nativeElement as HTMLElement)
        .querySelector('.hint')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim() ?? null
    );
  }

  it('is named after what the place is for', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-label')?.textContent).toBe(
      'Desde',
    );
  });

  it('searches what is typed once the typing pauses, and not for a single letter', () => {
    fixture.componentInstance['type']('i');
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    http.expectNone(() => true);

    // Three keys in a row are one search.
    fixture.componentInstance['type']('ib');
    fixture.componentInstance['type']('iba');
    fixture.componentInstance['type']('ibar');
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    http.expectOne('/api/v1/places?q=ibar').flush([ibarra, ibarraOfOrozko]);
    fixture.detectChanges();

    expect(fixture.componentInstance['suggestions']()).toEqual([ibarra, ibarraOfOrozko]);
    // Each is told from its namesakes by where it is.
    expect(fixture.componentInstance['where'](ibarra)).toBe('Gipuzkoa');
    expect(fixture.componentInstance['where'](ibarraOfOrozko)).toBe('Orozko, Bizkaia');
    expect(hint()).toBeNull();
  });

  it('shows the other name a place was found by, under the one it goes by', () => {
    const oldTown = place('zazpikaleak', 'Zazpikaleak', 'Bilbao', 'BIZKAIA', ['Casco Viejo']);
    type('casco');
    http.expectOne('/api/v1/places?q=casco').flush([oldTown]);
    fixture.detectChanges();

    expect(fixture.componentInstance['foundBy'](oldTown)).toBe('Casco Viejo');
    expect(fixture.componentInstance['where'](oldTown)).toBe('Bilbao, Bizkaia');

    // Found by its own name, it is shown by that alone.
    type('zazpi');
    http.expectOne('/api/v1/places?q=zazpi').flush([oldTown]);
    fixture.detectChanges();
    expect(fixture.componentInstance['foundBy'](oldTown)).toBeNull();
    expect(fixture.componentInstance['said'](oldTown)).toBeNull();
  });

  it('says what a place is before where it is, when it is driven to and not lived in', () => {
    const hospital: Place = {
      ...place(
        'gurutzetako-ospitalea',
        'Gurutzetako Unibertsitate Ospitalea',
        'Barakaldo',
        'BIZKAIA',
        ['Hospital Universitario de Cruces'],
      ),
      kind: 'HOSPITAL',
    };
    type('gurutz');
    http.expectOne('/api/v1/places?q=gurutz').flush([hospital]);
    fixture.detectChanges();
    expect(fixture.componentInstance['said'](hospital)).toEqual({
      text: 'Hospital',
      another: false,
    });

    // Found by another name, that one says what it is as well.
    type('cruces');
    http.expectOne('/api/v1/places?q=cruces').flush([hospital]);
    fixture.detectChanges();
    expect(fixture.componentInstance['said'](hospital)).toEqual({
      text: 'Hospital Universitario de Cruces',
      another: true,
    });
  });

  it('gives the place chosen, shows it by its name, and takes it back when the typing goes on', () => {
    type('amur');
    http.expectOne('/api/v1/places?q=amur').flush([amurrio]);
    fixture.detectChanges();

    fixture.componentInstance['choose']({
      option: { value: amurrio },
    } as MatAutocompleteSelectedEvent);
    fixture.componentRef.setInput('place', amurrio);
    fixture.detectChanges();

    expect(picked).toEqual([amurrio]);
    expect(fixture.componentInstance['text']()).toBe('Amurrio');
    expect(fixture.componentInstance['nameOf'](amurrio)).toBe('Amurrio');
    // Nothing is searched while the box shows the place chosen.
    vi.advanceTimersByTime(250);
    expect(fixture.componentInstance['suggestions']()).toEqual([]);

    type('Amurri');
    expect(picked).toEqual([amurrio, null]);
    http.expectOne('/api/v1/places?q=Amurri').flush([amurrio]);
  });

  it('shows the place it is given, as one opened by its address is', () => {
    fixture.componentRef.setInput('place', ibarraOfOrozko);
    fixture.detectChanges();

    expect(fixture.componentInstance['text']()).toBe('Ibarra');
    expect((fixture.nativeElement as HTMLElement).querySelector('input')?.value).toBe('Ibarra');
  });

  it('says so when no place starts with what was typed, and when places cannot be searched', () => {
    type('zzz');
    http.expectOne('/api/v1/places?q=zzz').flush([]);
    fixture.detectChanges();
    expect(hint()).toBe(
      'No hay ningún lugar que empiece así. Prueba con el nombre de un pueblo, de un barrio o de una ciudad.',
    );

    type('amur');
    http
      .expectOne('/api/v1/places?q=amur')
      .flush('', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(hint()).toBe('Ahora mismo no se pueden buscar lugares. Prueba dentro de un momento.');
  });

  function place(
    slug: string,
    name: string,
    town: string,
    province: Place['province'],
    otherNames: string[] = [],
  ): Place {
    return {
      slug,
      name,
      otherNames,
      kind: 'VILLAGE',
      town: { slug: town.toLowerCase(), name: town },
      province,
      longitude: -2.7,
      latitude: 43,
    };
  }
});

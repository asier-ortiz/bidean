import { ApplicationRef, ResourceRef, resource, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { keptWhileLoading } from './kept';

describe('keptWhileLoading', () => {
  /** A resource whose answers the test gives one by one, each when it chooses. */
  function setUp() {
    const period = signal('year');
    const road = signal('N-1');
    const answers: { resolve: (value: string) => void; reject: (error: Error) => void }[] = [];
    const [figures, kept] = TestBed.runInInjectionContext(() => {
      const figures: ResourceRef<string | undefined> = resource({
        params: () => ({ period: period(), road: road() }),
        loader: () => new Promise<string>((resolve, reject) => answers.push({ resolve, reject })),
      });
      return [figures, keptWhileLoading(figures, road)] as const;
    });
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    return { period, road, answers, figures, kept, settle };
  }

  it('is null until the first value is in', async () => {
    const { answers, kept, settle } = setUp();
    TestBed.tick();
    expect(kept()).toBeNull();

    answers[0].resolve('a year of figures');
    await settle();
    expect(kept()).toBe('a year of figures');
  });

  it('keeps the value while the next one loads, then gives the new one', async () => {
    const { period, answers, figures, kept, settle } = setUp();
    TestBed.tick();
    answers[0].resolve('a year of figures');
    await settle();
    // Read as the page reads it to draw it: what is kept is what has been read.
    expect(kept()).toBe('a year of figures');

    period.set('all');
    TestBed.tick();
    expect(figures.hasValue()).toBe(false);
    expect(kept()).toBe('a year of figures');

    answers[1].resolve('every figure since 2021');
    await settle();
    expect(kept()).toBe('every figure since 2021');
  });

  it('lets go of the value when the next request fails', async () => {
    const { period, answers, kept, settle } = setUp();
    TestBed.tick();
    answers[0].resolve('a year of figures');
    await settle();
    expect(kept()).toBe('a year of figures');

    period.set('all');
    TestBed.tick();
    expect(kept()).toBe('a year of figures');
    answers[1].reject(new Error('no answer'));
    await settle();
    expect(kept()).toBeNull();
  });

  it('lets go of the value when it is of something else', async () => {
    const { road, answers, kept, settle } = setUp();
    TestBed.tick();
    answers[0].resolve('a year of figures');
    await settle();
    expect(kept()).toBe('a year of figures');

    road.set('AP-8');
    TestBed.tick();
    expect(kept()).toBeNull();
  });
});

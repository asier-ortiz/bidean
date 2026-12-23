import { ResourceRef, Signal, linkedSignal } from '@angular/core';

/**
 * A resource's value, kept while the next one loads. Asked again with other parameters (another
 * period, another filter), a resource has no value until the answer is in: the page drew its
 * "loading" in place of every figure and chart for a moment, and moved with it. With this the
 * figures stay, for the page to dim, until the new ones take their place.
 *
 * Null while there has been none. Null too once the request fails, when the figures of another
 * period would pass for those asked for, and when what the values are of (`of`: a road, say) is no
 * longer the same.
 *
 * What is kept is the value last read: a template reads it every time it draws, which is all this
 * is for.
 */
export function keptWhileLoading<T>(
  resource: ResourceRef<T | undefined>,
  of: () => unknown = () => null,
): Signal<T | null> {
  return linkedSignal<{ value: T | undefined; loading: boolean; of: unknown }, T | null>({
    source: () => ({
      value: resource.hasValue() ? resource.value() : undefined,
      loading: resource.isLoading(),
      of: of(),
    }),
    computation: (now, previous) =>
      now.value ??
      (now.loading && previous && Object.is(previous.source.of, now.of) ? previous.value : null),
  });
}

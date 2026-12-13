/**
 * Geometry of the road strip: where each incident and camera falls along the road, in percent of its
 * width. Markers that would overlap at the strip's current width are merged into one with a count.
 */
export interface StripItem {
  id: string;
  from: number;
  to: number | null;
}

export interface Segment<T extends StripItem> {
  item: T;
  /** Left edge, percent of the strip. */
  left: number;
  /** Width in percent; zero for a single kilometre point. */
  width: number;
}

export interface Cluster<T extends StripItem> {
  items: T[];
  /** Centre of the marker, percent of the strip. */
  left: number;
}

export interface StripLayout<I extends StripItem, C extends StripItem> {
  from: number;
  to: number;
  ticks: { km: number; left: number }[];
  /** The stretch of road each incident affects, drawn on the asphalt. */
  segments: Segment<I>[];
  incidents: Cluster<I>[];
  cameras: Cluster<C>[];
}

const STEPS = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200];

/**
 * @param markerRoom how much of the strip, in percent, one marker needs to stay clear of the next
 */
export function layoutStrip<I extends StripItem, C extends StripItem>(
  kmFrom: number,
  kmTo: number,
  incidents: I[],
  cameras: C[],
  markerRoom: number,
): StripLayout<I, C> {
  let [from, to] = kmFrom <= kmTo ? [kmFrom, kmTo] : [kmTo, kmFrom];
  if (to - from < 2) {
    from = Math.max(0, from - 1);
    to = from + 2;
  }
  const span = to - from;
  const percent = (km: number) => Math.min(100, Math.max(0, ((km - from) / span) * 100));

  const step = STEPS.find((candidate) => span / candidate <= 7) ?? STEPS[STEPS.length - 1];
  const ticks: { km: number; left: number }[] = [];
  for (let km = Math.ceil(from / step) * step; km <= to + 1e-9; km += step) {
    ticks.push({ km: Math.round(km * 10) / 10, left: percent(km) });
  }

  const segments = incidents.map((item) => {
    const low = percent(Math.min(item.from, item.to ?? item.from));
    const high = percent(Math.max(item.from, item.to ?? item.from));
    return { item, left: low, width: high - low };
  });

  return {
    from,
    to,
    ticks,
    segments,
    incidents: cluster(
      segments.map((segment) => ({ item: segment.item, left: segment.left + segment.width / 2 })),
      markerRoom,
    ),
    cameras: cluster(
      cameras.map((item) => ({ item, left: percent(item.from) })),
      markerRoom,
    ),
  };
}

/** Merges each marker into the previous one when it would land closer than `room` to its centre. */
function cluster<T extends StripItem>(
  placed: { item: T; left: number }[],
  room: number,
): Cluster<T>[] {
  const groups: { items: T[]; sum: number }[] = [];
  const centre = (group: { items: T[]; sum: number }) => group.sum / group.items.length;
  for (const { item, left } of [...placed].sort((a, b) => a.left - b.left)) {
    const last = groups.at(-1);
    if (last && left - centre(last) < room) {
      last.items.push(item);
      last.sum += left;
    } else {
      groups.push({ items: [item], sum: left });
    }
  }
  return groups.map((group) => ({ items: group.items, left: centre(group) }));
}

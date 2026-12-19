/**
 * What one address may ask the page server to render in a minute. A page is the dearest thing the
 * server gives: it is rendered anew for every request, a few tens of milliseconds of one processor
 * each, so a single client asking without pause could keep everybody else waiting. A visitor asks for
 * one page and moves through the rest in the browser; the limit is for the many who share an address
 * behind a mobile network or an office. It does nothing against requests spread over thousands of
 * addresses: that is for whatever stands in front of the server.
 */
export class PageLimit {
  /** Each address's pages in its current window, which starts with the first of them. */
  private readonly windows = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** @returns 0 when the page may be rendered, or the seconds until the client may ask again */
  take(client: string): number {
    const now = this.now();
    let window = this.windows.get(client);
    if (!window || window.until <= now) {
      if (this.windows.size >= MAX_CLIENTS) {
        this.forgetEnded(now);
      }
      window = { count: 0, until: now + this.windowMs };
      this.windows.set(client, window);
    }
    window.count++;
    return window.count <= this.max ? 0 : Math.max(1, Math.ceil((window.until - now) / 1000));
  }

  /** Windows that are over, and all of them if that is not enough: memory is not for the taking either. */
  private forgetEnded(now: number): void {
    for (const [client, window] of this.windows) {
      if (window.until <= now) {
        this.windows.delete(client);
      }
    }
    if (this.windows.size >= MAX_CLIENTS) {
      this.windows.clear();
    }
  }
}

const MAX_CLIENTS = 100_000;

/**
 * What an address's requests are counted under: an IPv4 address as it is, an IPv6 one by its /64,
 * which is what one subscriber is given and could otherwise change address at will. Null for an
 * address of the server's own network (the container's health check, a developer's machine), which
 * is never counted; and so nobody is, rather than everybody at once, should a proxy in front ever
 * fail to say who the visitor is. The API counts the same way (ClientAddress.java).
 */
export function countedClient(address: string | null | undefined): string | null {
  let text = (address ?? '').trim().toLowerCase();
  if (!text) {
    return null;
  }
  // An IPv4 address as a socket that listens on both protocols gives it.
  text = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(text)?.[1] ?? text;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(text);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    const internal =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254);
    return internal ? null : text;
  }
  const groups = text.includes(':') ? ipv6Groups(text) : null;
  if (!groups) {
    // Not an address at all: counted under whatever it says.
    return text;
  }
  const first = groups[0];
  const unspecifiedOrLoopback = groups.slice(0, 7).every((group) => group === 0) && groups[7] <= 1;
  // Unique local (fc00::/7) and link-local (fe80::/10).
  if (unspecifiedOrLoopback || (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80) {
    return null;
  }
  return (
    groups
      .slice(0, 4)
      .map((group) => group.toString(16).padStart(4, '0'))
      .join('') + '/64'
  );
}

/** The eight groups of an IPv6 address, with its `::` written out; null when it is not one. */
function ipv6Groups(address: string): number[] | null {
  const halves = address.split('%')[0].split('::');
  if (halves.length > 2) {
    return null;
  }
  const parse = (half: string) => (half ? half.split(':') : []);
  const [left, right] = [parse(halves[0]), parse(halves[1] ?? '')];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) {
    return null;
  }
  const groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  return groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))
    ? groups.map((group) => parseInt(group, 16))
    : null;
}

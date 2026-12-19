import { PageLimit, countedClient } from './page-limit';

describe('PageLimit', () => {
  it('turns an address away once it has asked for too many pages in a minute', () => {
    let now = 0;
    const limit = new PageLimit(3, 60_000, () => now);

    expect([1, 2, 3].map(() => limit.take('203.0.113.7'))).toEqual([0, 0, 0]);
    now = 20_000;
    // Told how long is left of its minute, which began with its first page.
    expect(limit.take('203.0.113.7')).toBe(40);
    // Everybody else is served as before.
    expect(limit.take('203.0.113.8')).toBe(0);

    now = 60_000;
    expect(limit.take('203.0.113.7')).toBe(0);
  });
});

describe('countedClient', () => {
  it('counts a visitor under its address', () => {
    expect(countedClient('203.0.113.7')).toBe('203.0.113.7');
    expect(countedClient('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('counts every address of one IPv6 subscriber together', () => {
    expect(countedClient('2001:db8:12:34:aaaa:bbbb:cccc:dddd')).toBe('20010db800120034/64');
    expect(countedClient('2001:DB8:12:34::1')).toBe('20010db800120034/64');
    expect(countedClient('2001:db8:12:35::1')).toBe('20010db800120035/64');
  });

  it("never counts the server's own network", () => {
    for (const address of [
      '127.0.0.1',
      '::ffff:127.0.0.1',
      '10.0.4.75',
      '172.18.0.5',
      '192.168.1.20',
      '169.254.3.4',
      '::1',
      'fd00::5',
      'fe80::1%eth0',
      '',
      undefined,
    ]) {
      expect(countedClient(address)).toBeNull();
    }
    // 172.32 is past the private block.
    expect(countedClient('172.32.0.1')).toBe('172.32.0.1');
  });

  it('counts what is not an address under what it says', () => {
    expect(countedClient('unknown')).toBe('unknown');
    expect(countedClient('1:2:3')).toBe('1:2:3');
  });
});

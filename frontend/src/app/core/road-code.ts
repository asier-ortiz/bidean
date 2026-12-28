/**
 * Road codes as the backend stores them: upper-case prefix, a hyphen and a number (`AP-68`). Users
 * type them in every way (`ap68`, `n 1`, `N-I`); this mirrors the backend's RoadCode.parse so that
 * the search box understands the same spellings as the API.
 */
const PREFIX_AND_NUMBER = /^([A-Z]{1,3})-?(\d{1,4})-?([A-Z]?)$/;
const ROMAN_NATIONAL = /^N-?(I|II|III|IV|V|VI)$/;
const ROMAN: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6' };
/**
 * Roads that go by more than one name, by those that are not the page's, as the backend reads them:
 * the N-637 is the BI-30 it has become, the BI-10 is the A-8's stretch through Bilbao, and the
 * autovía between Beasain and Bergara, the A-636, is the AP-636 of the maps and was the GI-632.
 */
const SAME_ROAD: Record<string, string> = {
  'N-637': 'BI-30',
  'BI-10': 'A-8',
  'AP-636': 'A-636',
  'GI-632': 'A-636',
};

export function parseRoadCode(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const compact = raw.trim().toUpperCase().replace(/\s+/g, '');
  const roman = ROMAN_NATIONAL.exec(compact);
  if (roman) {
    return `N-${ROMAN[roman[1]]}`;
  }
  const match = PREFIX_AND_NUMBER.exec(compact);
  if (!match) {
    return null;
  }
  const code = `${match[1]}-${match[2]}${match[3]}`;
  return SAME_ROAD[code] ?? code;
}

/**
 * Every way a canonical code may be written elsewhere: OpenStreetMap, for one, writes the radial
 * national roads in Roman numerals, so `N-1` is also `N-I`, hyphenates the letter of a branch road,
 * so `N-121A` is also `N-121-A`, and maps the A-8's stretch through Bilbao as the BI-10.
 */
export function roadCodeSpellings(code: string): string[] {
  const others = Object.entries(SAME_ROAD)
    .filter(([, road]) => road === code)
    .map(([other]) => other);
  const national = /^N-([1-6])$/.exec(code);
  const roman = national
    ? Object.entries(ROMAN).find(([, arabic]) => arabic === national[1])?.[0]
    : undefined;
  if (roman) {
    return [code, `N-${roman}`, ...others];
  }
  const branch = /^([A-Z]{1,3}-\d{1,4})([A-Z])$/.exec(code);
  return [code, ...(branch ? [`${branch[1]}-${branch[2]}`] : []), ...others];
}

/** Lower-case form used in page URLs: `ap-68`. */
export function roadSlug(code: string): string {
  return code.toLowerCase();
}

/**
 * Which sign colours a road gets: blue for motorways (AP-, and A- with one or two digits), red for
 * national roads, and the foral networks of each province for everything else.
 */
export type RoadNetwork = 'motorway' | 'national' | 'regional';

export function roadNetwork(code: string): RoadNetwork {
  const [prefix, number = ''] = code.split('-');
  if (prefix === 'AP' || (prefix === 'A' && /^\d{1,2}$/.test(number))) {
    return 'motorway';
  }
  return prefix === 'N' ? 'national' : 'regional';
}

/** Typed text that could be the start of a road code, normalised for prefix matching: `ap6` → `AP-6`. */
export function roadQuery(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, '');
  const match = /^([A-Z]{1,3})-?(\d*)$/.exec(compact);
  if (!match) {
    return compact;
  }
  return match[2] ? `${match[1]}-${match[2]}` : match[1];
}

/**
 * Where a road is listed among all roads: the motorways and national roads together, as their signs
 * show, and every other road with its province's network, which its prefix tells.
 */
export type RoadGroup = 'motorway' | 'national' | 'araba' | 'bizkaia' | 'gipuzkoa' | 'other';

export function roadGroup(code: string): RoadGroup {
  const network = roadNetwork(code);
  if (network !== 'regional') {
    return network;
  }
  const prefix = code.split('-')[0];
  return prefix === 'A'
    ? 'araba'
    : prefix === 'BI'
      ? 'bizkaia'
      : prefix === 'GI'
        ? 'gipuzkoa'
        : 'other';
}

// The prepared file behind "Food near a bus stop", and the small amount of
// work the page does with it. The file is made once a week by
// scripts/food-near-a-stop/build.ts and checked by the same `problemsWith`
// rules the page uses, so a broken file never reaches a person as an empty list.
//
// Everything here runs on the person's device. Nothing they look up is sent.

export const FILE_VERSION = 1;
export const DATA_URL = '/data/food-near-a-stop.json';

/** USDA record number, name, kind (index into `kinds`), address, city, ZIP, latitude, longitude. */
export type StoreRow = [id: number, name: string, kind: number, address: string, city: string, zip: string, lat: number, lon: number];
/** Trips on a usual day. null means the schedule does not cover that kind of day. */
export type Trips = number | null;
/** Direction ('' when the stop has none), then trips on a weekday, Saturday and Sunday. */
export type SideRow = [direction: string, weekday: Trips, saturday: Trips, sunday: Trips];
/** Metro stop numbers at this place (first one is its id), name, routes (indexes into `routes`), sides, latitude, longitude. */
export type StopRow = [numbers: string[], name: string, routes: number[], sides: SideRow[], lat: number, lon: number];

export interface FoodFile {
  version: number;
  area: string;
  /** Day the weekly job last read both lists. */
  madeOn: string;
  /** Day USDA last changed its store list. */
  storesDate: string;
  /** Last day the bus and train schedule covers. */
  scheduleThrough: string;
  kinds: string[];
  routes: string[];
  stores: StoreRow[];
  stops: StopRow[];
}

/** USDA store kinds that are mainly groceries. The rest show only on request. */
export const GROCERY_KINDS: ReadonlyArray<string> = ['Super Store', 'Supermarket', 'Grocery Store'];

const KIND_LABELS: Record<string, string> = {
  'Super Store': 'Supermarket or big store with groceries',
  Supermarket: 'Supermarket',
  'Grocery Store': 'Grocery store',
  'Convenience Store': 'Convenience store',
  'Farmers and Markets': 'Farmers market or farm stand',
  'Specialty Store': 'Specialty food store',
  Other: 'Other store',
};
export const kindLabel = (kind: string): string => KIND_LABELS[kind] ?? kind;

export interface Point { lat: number; lon: number }

const EARTH_MILES = 3958.8;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance in miles. A real walk is longer. */
export function milesBetween(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface NearbyStore {
  id: number;
  name: string;
  kind: string;
  address: string;
  city: string;
  zip: string;
  miles: number;
}

export function closestStores(file: FoodFile, from: Point, options: { all: boolean; count?: number }): NearbyStore[] {
  return file.stores
    .filter(([, , kind]) => options.all || GROCERY_KINDS.includes(file.kinds[kind]))
    .map(([id, name, kind, address, city, zip, lat, lon]) => ({
      id, name, kind: file.kinds[kind], address, city, zip, miles: milesBetween(from, { lat, lon }),
    }))
    .sort((a, b) => a.miles - b.miles || a.name.localeCompare(b.name))
    .slice(0, options.count ?? 5);
}

const words = (text: string): string[] =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'.]/g, '').split(/[^a-z0-9]+/).filter((w) => w && w !== 'at' && w !== 'and');

/** Streets people shorten or spell out in more than one way. */
const SAME: Record<string, string> = { saint: 'st', street: 'st', avenue: 'ave', av: 'ave', boulevard: 'blvd', road: 'rd', drive: 'dr', doctor: 'dr', metro: 'metrolink', station: '', stop: '' };
const plain = (text: string): string[] => words(text).map((w) => SAME[w] ?? w).filter(Boolean);

/** Stops whose name has every word typed, in any order. Stations come before street corners. A stop number works too. */
export function findStops(file: FoodFile, typed: string, limit = 20): StopRow[] {
  const query = typed.trim();
  if (!query) return [];
  const byNumber = /^\d{2,6}$/.test(query) ? file.stops.filter(([numbers]) => numbers.includes(query)) : [];
  const wanted = plain(query);
  if (wanted.length === 0) return byNumber;
  const scored: Array<{ stop: StopRow; score: number }> = [];
  for (const stop of file.stops) {
    if (byNumber.includes(stop)) continue;
    const have = plain(stop[1]);
    let score = 0;
    const all = wanted.every((w) => {
      if (have.includes(w)) { score += 2; return true; }
      if (have.some((h) => h.startsWith(w))) { score += 1; return true; }
      return false;
    });
    if (all) scored.push({ stop, score: score + (have[0]?.startsWith(wanted[0]) ? 0.5 : 0) + (stop[1].includes(' at ') ? 0 : 0.25) });
  }
  scored.sort((a, b) => b.score - a.score || a.stop[1].localeCompare(b.stop[1]));
  return [...byNumber, ...scored.map((s) => s.stop)].slice(0, limit);
}

export function stopsNear(file: FoodFile, from: Point, count = 5): Array<{ stop: StopRow; miles: number }> {
  return file.stops
    .map((stop) => ({ stop, miles: milesBetween(from, { lat: stop[4], lon: stop[5] }) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count);
}

export const stopByNumber = (file: FoodFile, number: string): StopRow | undefined =>
  file.stops.find(([numbers]) => numbers.includes(number));

/** Today in St. Louis, as YYYY-MM-DD. */
export function todayInStLouis(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The store list gets a warning after this many days without a fresh read. */
export const STORES_OLD_AFTER_DAYS = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 160;
const inRegion = (lat: unknown, lon: unknown): boolean =>
  typeof lat === 'number' && typeof lon === 'number' && lat > 38.3 && lat < 39 && lon > -90.9 && lon < -90;
const isTrips = (v: unknown): v is Trips => v === null || (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 2000);

/** Reasons a file cannot be used, in plain words. An empty list means it is fine. */
export function problemsWith(raw: unknown): string[] {
  const f = raw as Partial<FoodFile> | null;
  if (!f || typeof f !== 'object') return ['The file is not a list of stores and stops.'];
  if (f.version !== FILE_VERSION) return [`The file is version ${String(f.version)}, not ${FILE_VERSION}.`];
  const problems: string[] = [];
  if (!isText(f.area)) problems.push('The area has no name.');
  for (const key of ['madeOn', 'storesDate', 'scheduleThrough'] as const) {
    if (typeof f[key] !== 'string' || !DAY.test(f[key]) || Number.isNaN(Date.parse(f[key]))) problems.push(`${key} is not a date.`);
  }
  const { kinds, routes, stores, stops } = f;
  if (!Array.isArray(kinds) || !kinds.every(isText) || !Array.isArray(routes) || !routes.every(isText)) return [...problems, 'The kinds or routes are not lists of names.'];
  if (!Array.isArray(stores) || !Array.isArray(stops)) return [...problems, 'The stores or stops are missing.'];
  if (stores.length < 300) problems.push(`Only ${stores.length} stores are listed.`);
  if (stops.length < 1000) problems.push(`Only ${stops.length} stops are listed.`);
  const badStore = stores.find((s) => !Array.isArray(s) || s.length !== 8 || !Number.isInteger(s[0]) || !isText(s[1]) || !kinds[s[2]] || !isText(s[3]) || !isText(s[4]) || !/^\d{5}$/.test(s[5]) || !inRegion(s[6], s[7]));
  if (badStore) problems.push(`A store record is not complete: ${JSON.stringify(badStore).slice(0, 160)}`);
  const badStop = stops.find((s) => !Array.isArray(s) || s.length !== 6 || !Array.isArray(s[0]) || s[0].length === 0 || !s[0].every((n) => /^\d{1,6}$/.test(n)) || !isText(s[1])
    || !Array.isArray(s[2]) || s[2].length === 0 || !s[2].every((r) => Boolean(routes[r])) || !Array.isArray(s[3]) || s[3].length === 0
    || !s[3].every((d) => Array.isArray(d) && d.length === 4 && typeof d[0] === 'string' && d.slice(1).every(isTrips)) || !inRegion(s[4], s[5]));
  if (badStop) problems.push(`A stop record is not complete: ${JSON.stringify(badStop).slice(0, 160)}`);
  if (!badStore && new Set(stores.map((s) => s[0])).size !== stores.length) problems.push('A store is listed twice.');
  if (!badStop) {
    const numbers = stops.flatMap((s) => s[0]);
    if (new Set(numbers).size !== numbers.length) problems.push('A stop number is listed twice.');
  }
  if (!badStore && !stores.some((s) => GROCERY_KINDS.includes(kinds[s[2]]))) problems.push('No store is a grocery store.');
  return problems;
}

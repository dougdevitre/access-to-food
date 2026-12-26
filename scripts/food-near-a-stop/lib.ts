// Turns the two public lists into the one small file the page reads.
// No network and no disk here, so every rule can be tested with made-up rows.
import {
  FILE_VERSION, daysBetween, milesBetween,
  type FoodFile, type Point, type SideRow, type StopRow, type StoreRow, type Trips,
} from '../../src/lib/foodNearStop.ts';

/** A list we cannot trust. The job stops, and the last good file stays in place. */
export class DataProblem extends Error {}

export const STORE_LAYER =
  'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0';
const STORE_AREA = "State='MO' AND County IN ('ST LOUIS','ST LOUIS CITY')";
export const STORE_PAGE = 1000;
export const SCHEDULE_ZIP = 'https://www.metrostlouis.org/Transit/google_transit.zip';

// ---------- area ----------

export interface Area { id: string; name: string; rings: number[][][] }

export function inside(point: Point, rings: number[][][]): boolean {
  let within = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > point.lat !== yj > point.lat && point.lon < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi) within = !within;
    }
  }
  return within;
}
export const inArea = (point: Point, areas: Area[]): boolean => areas.some((a) => inside(point, a.rings));

// ---------- plain text ----------

/** Outside text becomes one line of ordinary characters, cut to a sane length. */
export const clean = (value: unknown, max = 120): string =>
  String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- SNAP stores ----------

export const storeCountUrl = (): string =>
  `${STORE_LAYER}/query?${new URLSearchParams({ where: STORE_AREA, returnCountOnly: 'true', f: 'json' })}`;

export const storePageUrl = (afterId: number): string =>
  `${STORE_LAYER}/query?${new URLSearchParams({
    where: `${STORE_AREA} AND ObjectId>${afterId}`,
    outFields: 'ObjectId,Record_ID,Store_Name,Store_Street_Address,City,Zip_Code,Store_Type,Latitude,Longitude',
    returnGeometry: 'false', orderByFields: 'ObjectId', resultRecordCount: String(STORE_PAGE), f: 'json',
  })}`;

function answer(raw: unknown, what: string): Record<string, unknown> {
  const body = raw as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') throw new DataProblem(`${what}: the answer was not readable.`);
  if (body.error) throw new DataProblem(`${what}: the service sent an error: ${clean((body.error as { message?: unknown }).message)}`);
  return body;
}

export function readCount(raw: unknown): number {
  const count = answer(raw, 'Store count').count;
  if (!Number.isInteger(count)) throw new DataProblem('Store count: the answer held no number.');
  return count as number;
}

/** The day USDA last changed its list, in St. Louis time. */
export function readStoresDate(raw: unknown, now: Date): string {
  const info = answer(raw, 'Store list').editingInfo as { dataLastEditDate?: unknown; lastEditDate?: unknown } | undefined;
  const ms = Number(info?.dataLastEditDate ?? info?.lastEditDate);
  if (!Number.isFinite(ms) || ms < Date.UTC(2024, 0, 1) || ms > now.getTime() + 86_400_000) {
    throw new DataProblem('Store list: it does not say when it was last changed.');
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

export type StoreRecord = Record<string, unknown>;

export function readStorePage(raw: unknown, afterId: number): { records: StoreRecord[]; lastId: number } {
  const features = answer(raw, 'Store list').features;
  if (!Array.isArray(features)) throw new DataProblem('Store list: the answer held no stores.');
  let lastId = afterId;
  const records = features.map((f) => {
    const a = (f as { attributes?: StoreRecord } | null)?.attributes ?? {};
    const id = Number(a.ObjectId);
    if (!Number.isInteger(id) || id <= lastId) throw new DataProblem('Store list: the records came out of order.');
    lastId = id;
    return a;
  });
  return { records, lastId };
}

export interface StoreResult { kinds: string[]; stores: StoreRow[]; leftOut: { incomplete: number; outsideArea: number; repeated: number } }

export function makeStores(records: StoreRecord[], areas: Area[]): StoreResult {
  const kinds: string[] = [];
  const byPlace = new Map<string, StoreRow>();
  const ids = new Set<number>();
  const leftOut = { incomplete: 0, outsideArea: 0, repeated: 0 };
  for (const r of records) {
    const id = Number(r.Record_ID);
    const name = clean(r.Store_Name).replace(/\b(\S+) \1$/, '$1');
    const address = clean(r.Store_Street_Address);
    const city = clean(r.City).replace(/^(St\.?|Saint) Louis$/i, 'St. Louis');
    const zip = clean(r.Zip_Code).slice(0, 5);
    const kindName = clean(r.Store_Type, 40) || 'Other';
    const lat = Math.round(Number(r.Latitude) * 1e5) / 1e5;
    const lon = Math.round(Number(r.Longitude) * 1e5) / 1e5;
    if (!Number.isInteger(id) || id <= 0 || !name || !address || !city || !/^\d{5}$/.test(zip) || !lat || !lon) { leftOut.incomplete += 1; continue; }
    if (!inArea({ lat, lon }, areas)) { leftOut.outsideArea += 1; continue; }
    const place = `${name}|${address}|${zip}`.toLowerCase();
    if (byPlace.has(place) || ids.has(id)) { leftOut.repeated += 1; continue; }
    let kind = kinds.indexOf(kindName);
    if (kind < 0) kind = kinds.push(kindName) - 1;
    ids.add(id);
    byPlace.set(place, [id, name, kind, address, city, zip, lat, lon]);
  }
  return { kinds, stores: [...byPlace.values()].sort((a, b) => a[0] - b[0]), leftOut };
}

// ---------- bus and train schedule (GTFS tables) ----------

/** Splits one CSV line, with "quoted, values" and doubled quotes. */
export function splitCsv(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cell); cell = ''; } else cell += c;
  }
  if (quoted) throw new DataProblem('A schedule row has an open quote.');
  out.push(cell);
  return out;
}

/** Calls `use` with the named columns of every row. The order of columns can change between files. */
export function eachRow(table: string, text: string, columns: string[], use: (cells: string[]) => void): number {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = splitCsv(lines[0] ?? '').map((h) => h.trim());
  const at = columns.map((c) => header.indexOf(c));
  const missing = columns.filter((_, i) => at[i] < 0);
  if (missing.length > 0) throw new DataProblem(`${table} has no column named ${missing.join(', ')}.`);
  let rows = 0;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '') continue;
    const cells = splitCsv(lines[i]);
    if (cells.length !== header.length) throw new DataProblem(`${table} row ${i + 1} has ${cells.length} columns, not ${header.length}.`);
    use(at.map((c) => cells[c].trim()));
    rows += 1;
  }
  return rows;
}

const iso = (yyyymmdd: string): string => {
  if (!/^\d{8}$/.test(yyyymmdd)) throw new DataProblem(`"${clean(yyyymmdd, 20)}" is not a schedule date.`);
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
};
const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

export interface Services { /** Which services run on each day looked at. */ byDay: Map<string, Set<string>>; through: string }

/** Which services run on each of the next `days` days, holidays included. */
export function readServices(calendar: string, exceptions: string, today: string, days = 28): Services {
  const window = Array.from({ length: days }, (_, i) => addDays(today, i));
  const byDay = new Map(window.map((d) => [d, new Set<string>()]));
  let through = '';
  eachRow('calendar.txt', calendar, ['service_id', 'start_date', 'end_date', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
    ([service, start, end, ...week]) => {
      const from = iso(start);
      const to = iso(end);
      if (to > through && week.includes('1')) through = to;
      for (const day of window) if (day >= from && day <= to && week[weekdayOf(day)] === '1') byDay.get(day)!.add(service);
    });
  eachRow('calendar_dates.txt', exceptions, ['service_id', 'exception_type', 'date'], ([service, type, date]) => {
    const running = byDay.get(iso(date));
    if (type === '1') running?.add(service);
    else if (type === '2') running?.delete(service);
    else throw new DataProblem(`calendar_dates.txt has an unknown exception type "${clean(type, 10)}".`);
  });
  if (!through) throw new DataProblem('The schedule gives no service dates.');
  if (through < today) throw new DataProblem(`The schedule ended on ${through}.`);
  for (const day of window) if (day > through) byDay.delete(day);
  return { byDay, through };
}

/** The most common value. A tie goes to the lower one, so we never promise extra trips. */
export function usual(counts: number[]): Trips {
  if (counts.length === 0) return null;
  const seen = new Map<number, number>();
  for (const c of counts) seen.set(c, (seen.get(c) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

const DIRECTIONS: Record<string, string> = { NB: 'Northbound', SB: 'Southbound', EB: 'Eastbound', WB: 'Westbound' };
const KEEP_CAPITALS = new Set(['ML', 'MLK', 'UMSL', 'STLCC', 'JJK', 'VA', 'IKEA', 'US', 'YMCA', 'II', 'III', 'SSM', 'BJC', 'SLU', 'MO']);

/** "GRAND @ ST. LOUIS NB" becomes "Grand at St. Louis" and "Northbound". */
export function stopName(raw: string): { name: string; direction: string } {
  const text = clean(raw);
  const found = /\s(NB|SB|EB|WB)$/.exec(text);
  const base = (found ? text.slice(0, found.index) : text).replace(/\s*@\s*/g, ' at ');
  const name = base.split(' ').map((word) => {
    if (word === 'at' || KEEP_CAPITALS.has(word) || /^I-?\d/.test(word)) return word;
    if (word === 'METROLINK') return 'MetroLink';
    return word.toLowerCase()
      .replace(/(^|[-/("#])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
      .replace(/^(Mc|O'|D')([a-z])/, (_, start: string, letter: string) => start + letter.toUpperCase());
  }).join(' ');
  return { name, direction: found ? DIRECTIONS[found[1]] : '' };
}

export interface ScheduleTables { stops: string; routes: string; trips: string; stopTimes: string; calendar: string; calendarDates: string }

interface Place { numbers: string[]; name: string; points: Point[]; sides: Map<string, Map<string, number>>; routes: Set<string> }

/** Stops with the same name this close together are one place, such as two sides of a street. */
const SAME_PLACE_MILES = 0.2;

export function makeStops(tables: ScheduleTables, areas: Area[], today: string): { routes: string[]; stops: StopRow[]; through: string; leftOut: { outsideArea: number; noTrips: number } } {
  const services = readServices(tables.calendar, tables.calendarDates, today);
  const leftOut = { outsideArea: 0, noTrips: 0 };

  const routeNames = new Map<string, string>();
  eachRow('routes.txt', tables.routes, ['route_id', 'route_type', 'route_short_name', 'route_long_name'], ([id, type, short, long]) => {
    const name = clean(long, 60);
    const number = clean(short, 12);
    if (!name && !number) throw new DataProblem(`Route ${clean(id, 20)} has no name.`);
    // Train lines have no number that riders use. Buses do, and names repeat across the river.
    routeNames.set(id, type === '3' ? [number, name].filter(Boolean).join(' ') : name || number);
  });

  const tripInfo = new Map<string, { route: string; service: string }>();
  eachRow('trips.txt', tables.trips, ['trip_id', 'route_id', 'service_id'], ([trip, route, service]) => {
    if (!routeNames.has(route)) throw new DataProblem(`Trip ${clean(trip, 20)} is on a route that is not listed.`);
    tripInfo.set(trip, { route, service });
  });

  // Group the two sides of a street, and the bays of a transit center, into one place.
  const places: Place[] = [];
  const placesByName = new Map<string, Place[]>();
  const sideOf = new Map<string, { place: Place; direction: string }>();
  eachRow('stops.txt', tables.stops, ['stop_id', 'stop_name', 'stop_lat', 'stop_lon'], ([id, rawName, rawLat, rawLon]) => {
    const point = { lat: Number(rawLat), lon: Number(rawLon) };
    if (!inArea(point, areas)) { leftOut.outsideArea += 1; return; }
    const { name, direction } = stopName(rawName);
    const same = placesByName.get(name) ?? [];
    let place = same.find((p) => p.points.some((q) => milesBetween(q, point) <= SAME_PLACE_MILES));
    if (!place) {
      place = { numbers: [], name, points: [], sides: new Map(), routes: new Set() };
      places.push(place);
      placesByName.set(name, [...same, place]);
    }
    place.numbers.push(id);
    place.points.push(point);
    sideOf.set(id, { place, direction });
  });

  // Count each trip once at each side of a place, by service.
  let strangers = 0;
  const seen = new Set<string>();
  eachRow('stop_times.txt', tables.stopTimes, ['trip_id', 'stop_id', 'pickup_type', 'drop_off_type'], ([trip, stop, pickup, dropOff]) => {
    if (pickup === '1' && dropOff === '1') return;
    const side = sideOf.get(stop);
    if (!side) return;
    const info = tripInfo.get(trip);
    if (!info) { strangers += 1; return; }
    const key = `${trip}|${side.place.numbers[0]}|${side.direction}`;
    if (seen.has(key)) return;
    seen.add(key);
    const counts = side.place.sides.get(side.direction) ?? new Map<string, number>();
    counts.set(info.service, (counts.get(info.service) ?? 0) + 1);
    side.place.sides.set(side.direction, counts);
    side.place.routes.add(info.route);
  });
  if (strangers > 0) throw new DataProblem(`stop_times.txt names ${strangers} trips that are not in trips.txt.`);

  const dayKinds: Array<(day: string) => boolean> = [
    (d) => weekdayOf(d) >= 1 && weekdayOf(d) <= 5, (d) => weekdayOf(d) === 6, (d) => weekdayOf(d) === 0,
  ];
  const daysOf = dayKinds.map((is) => [...services.byDay].filter(([d]) => is(d)).map(([, running]) => running));

  const routes: string[] = [];
  const order = ['', 'Northbound', 'Southbound', 'Eastbound', 'Westbound'];
  const stops: StopRow[] = [];
  for (const place of places) {
    const sides: SideRow[] = [...place.sides]
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([direction, byService]): SideRow => {
        const [weekday, saturday, sunday] = daysOf.map((days) =>
          usual(days.map((running) => [...running].reduce((sum, service) => sum + (byService.get(service) ?? 0), 0))));
        return [direction, weekday, saturday, sunday];
      })
      .filter(([, ...trips]) => trips.some((t) => t !== null && t > 0));
    if (sides.length === 0) { leftOut.noTrips += 1; continue; }
    const routeIndexes = [...new Set([...place.routes].map((r) => routeNames.get(r)!))]
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .map((name) => (routes.includes(name) ? routes.indexOf(name) : routes.push(name) - 1));
    const mean = (pick: (p: Point) => number) => Math.round((place.points.reduce((s, p) => s + pick(p), 0) / place.points.length) * 1e5) / 1e5;
    stops.push([place.numbers, place.name, routeIndexes, sides, mean((p) => p.lat), mean((p) => p.lon)]);
  }
  stops.sort((a, b) => a[1].localeCompare(b[1]) || Number(a[0][0]) - Number(b[0][0]));
  return { routes, stops, through: services.through, leftOut };
}

// ---------- the whole file ----------

/** One record per line, so a weekly change is easy to read on GitHub. */
export function writeFile(file: FoodFile): string {
  const rows = (list: unknown[]) => `[\n${list.map((r) => JSON.stringify(r)).join(',\n')}\n]`;
  const { stores, stops, ...head } = file;
  const top = Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `{\n${top},\n"stores": ${rows(stores)},\n"stops": ${rows(stops)}\n}\n`;
}

/** Reasons to keep the last good file: a list that suddenly shrank, grew or went back in time. */
export function changedTooMuch(next: FoodFile, last: FoodFile | null): string[] {
  if (!last) return [];
  const problems: string[] = [];
  for (const key of ['stores', 'stops'] as const) {
    const change = (next[key].length - last[key].length) / last[key].length;
    if (Math.abs(change) > 0.2) problems.push(`The number of ${key} went from ${last[key].length} to ${next[key].length}.`);
  }
  if (next.storesDate < last.storesDate) problems.push(`The store list is older than the last one (${next.storesDate}, was ${last.storesDate}).`);
  if (daysBetween(last.madeOn, next.madeOn) < 0) problems.push('The new file is dated before the last one.');
  return problems;
}

export const newFile = (parts: Omit<FoodFile, 'version'>): FoodFile => ({ version: FILE_VERSION, ...parts });

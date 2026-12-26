// Reads the two public lists and writes public/data/food-near-a-stop.json.
// Runs with plain Node 22.18 or newer and nothing installed:
//   node scripts/food-near-a-stop/build.ts [output file]
// It writes nothing unless every check passes.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { problemsWith, todayInStLouis, type FoodFile } from '../../src/lib/foodNearStop.ts';
import {
  DataProblem, SCHEDULE_ZIP, STORE_LAYER, STORE_PAGE, changedTooMuch, makeStops, makeStores, newFile, readCount,
  readServices, readStorePage, readStoresDate, storeCountUrl, storePageUrl, writeFile, type Area, type StoreRecord,
} from './lib.ts';

const LIVE_FILE = 'public/data/food-near-a-stop.json';
const MAX_ZIP_BYTES = 40_000_000;
const MAX_TABLE_BYTES = 120_000_000;

async function get(url: string, what: string): Promise<Response> {
  let last = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { 'user-agent': 'access-to-food weekly list refresh' } });
      if (response.ok) return response;
      last = `it answered ${response.status}`;
      await response.body?.cancel();
    } catch (error) {
      last = error instanceof Error ? error.message : 'no answer';
    }
    if (attempt < 3) await new Promise((done) => setTimeout(done, attempt * 5_000));
  }
  throw new DataProblem(`${what}: ${last}, after 3 tries.`);
}
const getJson = async (url: string, what: string): Promise<unknown> => {
  try {
    return await (await get(url, what)).json();
  } catch (error) {
    if (error instanceof DataProblem) throw error;
    throw new DataProblem(`${what}: the answer was not readable.`);
  }
};

async function readStores(now: Date): Promise<{ records: StoreRecord[]; date: string }> {
  const date = readStoresDate(await getJson(`${STORE_LAYER}?f=json`, 'Store list'), now);
  const expected = readCount(await getJson(storeCountUrl(), 'Store count'));
  const records: StoreRecord[] = [];
  let after = 0;
  for (let page = 0; page < 20; page += 1) {
    const { records: rows, lastId } = readStorePage(await getJson(storePageUrl(after), 'Store list'), after);
    records.push(...rows);
    if (rows.length < STORE_PAGE) break;
    after = lastId;
  }
  if (records.length !== expected) throw new DataProblem(`Store list: ${records.length} stores came back, but the service counts ${expected}.`);
  return { records, date };
}

async function readSchedule(): Promise<(name: string) => string> {
  const response = await get(SCHEDULE_ZIP, 'Bus schedule');
  if (Number(response.headers.get('content-length') ?? 0) > MAX_ZIP_BYTES) throw new DataProblem('Bus schedule: the file is far bigger than expected.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_ZIP_BYTES) throw new DataProblem('Bus schedule: the file is far bigger than expected.');
  const zip = join(mkdtempSync(join(tmpdir(), 'schedule-')), 'schedule.zip');
  writeFileSync(zip, bytes);
  // Only the named table is read, straight to memory. Nothing in the zip chooses a path on disk.
  return (name) => {
    try {
      return execFileSync('unzip', ['-p', zip, name], { encoding: 'utf8', maxBuffer: MAX_TABLE_BYTES, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      throw new DataProblem(`Bus schedule: ${name} is missing or damaged.`);
    }
  };
}

function lastGoodFile(): FoodFile | null {
  if (!existsSync(LIVE_FILE)) return null;
  const last = JSON.parse(readFileSync(LIVE_FILE, 'utf8')) as FoodFile;
  return problemsWith(last).length === 0 ? last : null;
}

async function main(): Promise<void> {
  const out = process.argv[2] ?? LIVE_FILE;
  const now = new Date();
  const today = todayInStLouis(now);
  const { areas } = JSON.parse(readFileSync(new URL('./area.json', import.meta.url), 'utf8')) as { areas: Area[] };

  const [stores, table] = await Promise.all([readStores(now), readSchedule()]);
  const shops = makeStores(stores.records, areas);
  const calendar = table('calendar.txt');
  const calendarDates = table('calendar_dates.txt');
  readServices(calendar, calendarDates, today);
  const ride = makeStops({
    stops: table('stops.txt'), routes: table('routes.txt'), trips: table('trips.txt'), stopTimes: table('stop_times.txt'), calendar, calendarDates,
  }, areas, today);

  const file = newFile({
    area: 'City of St. Louis and St. Louis County, Missouri',
    madeOn: today, storesDate: stores.date, scheduleThrough: ride.through,
    kinds: shops.kinds, routes: ride.routes, stores: shops.stores, stops: ride.stops,
  });
  const problems = [...problemsWith(file), ...changedTooMuch(file, lastGoodFile())];
  if (problems.length > 0) throw new DataProblem(problems.join(' '));

  mkdirSync(dirname(out), { recursive: true });
  const text = writeFile(file);
  writeFileSync(out, text);
  const lines = [
    `${file.stores.length} stores (USDA list changed ${file.storesDate}). Left out: ${shops.leftOut.incomplete} incomplete, ${shops.leftOut.outsideArea} with a map point outside the area, ${shops.leftOut.repeated} repeated.`,
    `${file.stops.length} stops on ${file.routes.length} routes (schedule through ${file.scheduleThrough}). Left out: ${ride.leftOut.outsideArea} stop numbers outside the area, ${ride.leftOut.noTrips} places with no trips in the next four weeks.`,
    `${Math.round(text.length / 1024)} KB written to ${out}.`,
  ];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.map((l) => `- ${l}`).join('\n')}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof DataProblem ? error.message : `Something unexpected went wrong: ${error instanceof Error ? error.message : String(error)}`;
  console.error(`No file was written. ${message}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `No file was written. ${message}\n`);
  if (process.env.REASON_FILE) writeFileSync(process.env.REASON_FILE, `${message}\n`);
  process.exit(1);
});

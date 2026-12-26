// Checks a new list file against the one now on the site, then puts it in place.
//   node scripts/food-near-a-stop/check.ts <new file>
// This is the only script that runs beside the job's permission to save, so it
// installs nothing, reads no network, and can write to one path only.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { problemsWith, type FoodFile } from '../../src/lib/foodNearStop.ts';
import { changedTooMuch, writeFile } from './lib.ts';

const LIVE_FILE = 'public/data/food-near-a-stop.json';
const MAX_BYTES = 1_500_000;

const from = process.argv[2];
if (!from) throw new Error('Name the new file.');
if (statSync(from).size > MAX_BYTES) throw new Error('The new file is far bigger than expected.');

const next = JSON.parse(readFileSync(from, 'utf8')) as FoodFile;
const last = existsSync(LIVE_FILE) ? (JSON.parse(readFileSync(LIVE_FILE, 'utf8')) as FoodFile) : null;
const problems = [...problemsWith(next), ...changedTooMuch(next, last && problemsWith(last).length === 0 ? last : null)];
if (problems.length > 0) throw new Error(problems.join(' '));

// Written again from the checked fields, so nothing else can ride along.
const { version, area, madeOn, storesDate, scheduleThrough, kinds, routes, stores, stops } = next;
writeFileSync(LIVE_FILE, writeFile({ version, area, madeOn, storesDate, scheduleThrough, kinds, routes, stores, stops }));
console.log(`${stores.length} stores and ${stops.length} stops are in place, read on ${madeOn}.`);

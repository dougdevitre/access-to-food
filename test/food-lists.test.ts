// The weekly job's rules, tested with made-up rows. A wrong count here could
// send someone to a stop where no bus comes, so each rule has its own case.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  changedTooMuch, eachRow, inArea, makeStops, makeStores, readCount, readServices, readStorePage, readStoresDate, splitCsv,
  stopName, usual, writeFile, type Area, type ScheduleTables,
} from '../scripts/food-near-a-stop/lib';
import { problemsWith, type FoodFile } from '../src/lib/foodNearStop';
import { madeUpFile } from './madeUpFoodFile';

const root = join(__dirname, '..');
const box: Area[] = [{ id: 'x', name: 'Box', rings: [[[-90.4, 38.5], [-90.2, 38.5], [-90.2, 38.7], [-90.4, 38.7], [-90.4, 38.5]]] }];
const store = (over: Record<string, unknown> = {}) => ({
  ObjectId: 1, Record_ID: 10, Store_Name: 'Corner Market', Store_Street_Address: '1 Main St', City: 'Saint Louis', Zip_Code: '63101',
  Store_Type: 'Grocery Store', Latitude: 38.6, Longitude: -90.3, ...over,
});

// 2027-01-04 is a Monday. Service A runs Monday to Friday, B Saturday, C Sunday.
const CALENDAR = `service_id,start_date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday
A,20261201,20270314,1,1,1,1,1,0,0
B,20261201,20270314,0,0,0,0,0,1,0
C,20261201,20270314,0,0,0,0,0,0,1`;
const NO_EXCEPTIONS = 'service_id,exception_type,date';
const TODAY = '2027-01-04';
const trips = (service: string, n: number, route = 'r1') => Array.from({ length: n }, (_, i) => ({ id: `${route}${service}${i}`, route, service }));
function tables(over: Partial<ScheduleTables> = {}): ScheduleTables {
  const all = [...trips('A', 12), ...trips('B', 5), ...trips('C', 0)];
  return {
    calendar: CALENDAR,
    calendarDates: NO_EXCEPTIONS,
    routes: 'route_id,route_type,route_short_name,route_long_name\nr1,3,70,Grand\nr2,0,,MetroLink Red Line\n',
    trips: `trip_id,route_id,service_id\n${all.map((t) => `${t.id},${t.route},${t.service}`).join('\n')}\n`,
    stops: `stop_id,stop_name,stop_lat,stop_lon
100,GRAND @ CHOUTEAU NB, 38.6000,-90.3000
101,GRAND @ CHOUTEAU SB, 38.6003,-90.3001
200,GRAND @ CHOUTEAU NB,38.5200,-90.2500
300,RIVER @ ILLINOIS EB,38.6000,-90.1000`,
    stopTimes: `trip_id,stop_id,pickup_type,drop_off_type\n${all.map((t) => `${t.id},100,0,0`).join('\n')}\n${all.slice(0, 3).map((t) => `${t.id},200,0,1`).join('\n')}\n`,
    ...over,
  };
}

describe('SNAP stores', () => {
  it('keeps complete stores in the area and counts what it leaves out', () => {
    const { kinds, stores, leftOut } = makeStores([
      store(), store({ Record_ID: 11 }), store({ Record_ID: 12, Store_Name: 'ALDI 73054 73054', Store_Street_Address: '2 Main St' }),
      store({ Record_ID: 13, Longitude: -90.1 }), store({ Record_ID: 14, Latitude: null }), store({ Record_ID: 15, Zip_Code: '' }),
    ], box);
    expect(stores).toEqual([
      [10, 'Corner Market', 0, '1 Main St', 'St. Louis', '63101', 38.6, -90.3],
      [12, 'ALDI 73054', 0, '2 Main St', 'St. Louis', '63101', 38.6, -90.3],
    ]);
    expect(kinds).toEqual(['Grocery Store']);
    expect(leftOut).toEqual({ incomplete: 2, outsideArea: 1, repeated: 1 });
  });

  it('turns hidden characters and line breaks into plain spaces', () => {
    const { stores } = makeStores([store({ Store_Name: 'Good\u202e\nFood\u0007  Shop' })], box);
    expect(stores[0][1]).toBe('Good Food Shop');
  });

  it('stops on an error answer, a missing list, or records out of order', () => {
    expect(() => readStorePage({ error: { message: 'Token required' } }, 0)).toThrow('Token required');
    expect(() => readStorePage({}, 0)).toThrow('no stores');
    expect(() => readStorePage({ features: [{ attributes: { ObjectId: 5 } }, { attributes: { ObjectId: 5 } }] }, 0)).toThrow('out of order');
    expect(() => readCount({ count: 'many' })).toThrow('no number');
  });

  it('reads the day USDA changed the list, and refuses a date in the future', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    expect(readStoresDate({ editingInfo: { dataLastEditDate: Date.parse('2026-12-17T19:00:00Z') } }, now)).toBe('2026-12-17');
    expect(() => readStoresDate({ editingInfo: { dataLastEditDate: Date.parse('2027-02-01T00:00:00Z') } }, now)).toThrow('when it was last changed');
    expect(() => readStoresDate({}, now)).toThrow('when it was last changed');
  });
});

describe('schedule tables', () => {
  it('reads quoted cells and any order of columns', () => {
    expect(splitCsv('a,"b, ""c""",d')).toEqual(['a', 'b, "c"', 'd']);
    const seen: string[][] = [];
    eachRow('t', '\uFEFFb,a\r\n1,2\r\n', ['a', 'b'], (cells) => { seen.push(cells); });
    expect(seen).toEqual([['2', '1']]);
  });

  it('stops on a missing column, a short row or an open quote', () => {
    expect(() => eachRow('stops.txt', 'a,b\n1,2', ['c'], () => {})).toThrow('stops.txt has no column named c');
    expect(() => eachRow('stops.txt', 'a,b\n1', ['a'], () => {})).toThrow('row 2 has 1 columns');
    expect(() => splitCsv('"a,b')).toThrow('open quote');
  });

  it('writes stop names the way people read them', () => {
    expect(stopName('GRAND @ ST. LOUIS NB        ')).toEqual({ name: 'Grand at St. Louis', direction: 'Northbound' });
    expect(stopName('MCCAUSLAND @ I-44 SB').name).toBe('McCausland at I-44');
    expect(stopName("LACLEDE'S LANDING METROLINK STATION")).toEqual({ name: "Laclede's Landing MetroLink Station", direction: '' });
    expect(stopName('DR. ML KING @ LUCAS-HUNT WB').name).toBe('Dr. ML King at Lucas-Hunt');
  });

  it('refuses a schedule that has ended', () => {
    expect(() => readServices(CALENDAR, NO_EXCEPTIONS, '2027-03-15')).toThrow('ended on 2027-03-14');
  });

  it('looks only at days the schedule covers', () => {
    const { byDay, through } = readServices(CALENDAR, NO_EXCEPTIONS, '2027-03-13');
    expect([...byDay.keys()]).toEqual(['2027-03-13', '2027-03-14']);
    expect(through).toBe('2027-03-14');
  });
});

describe('trips on a usual day', () => {
  it('takes the most common count, and the lower one in a tie', () => {
    expect(usual([20, 20, 5, 20])).toBe(20);
    expect(usual([20, 5, 20, 5])).toBe(5);
    expect(usual([])).toBeNull();
  });

  it('counts weekdays, Saturdays and Sundays apart, and shows no Sunday service as zero', () => {
    const { stops } = makeStops(tables(), box, TODAY);
    expect(stops.find((s) => s[0].includes('100'))![3]).toEqual([['Northbound', 12, 5, 0]]);
  });

  it('is not thrown off by one holiday', () => {
    const { stops } = makeStops(tables({ calendarDates: `${NO_EXCEPTIONS}\nA,2,20270118\nC,1,20270118` }), box, TODAY);
    expect(stops.find((s) => s[0].includes('100'))![3][0][1]).toBe(12);
  });

  it('says not known when no Sunday is left in the schedule', () => {
    const short = CALENDAR.replaceAll('20270314', '20270109');
    const { stops } = makeStops(tables({ calendar: short }), box, TODAY);
    expect(stops.find((s) => s[0].includes('100'))![3]).toEqual([['Northbound', 12, 5, null]]);
  });

  it('counts a trip once when it passes the same side twice, even with rows out of order', () => {
    const t = tables();
    const { stops } = makeStops({ ...t, stopTimes: `${t.stopTimes}r1A0,100,0,0\n` }, box, TODAY);
    expect(stops.find((s) => s[0].includes('100'))![3][0][1]).toBe(12);
  });

  it('skips a stop where no one can get on or off', () => {
    const t = tables();
    const { stops } = makeStops({ ...t, stopTimes: `${t.stopTimes}r1A0,101,1,1\n` }, box, TODAY);
    expect(stops.find((s) => s[0].includes('100'))![3]).toHaveLength(1);
  });

  it('stops when the tables do not match each other', () => {
    const t = tables();
    expect(() => makeStops({ ...t, stopTimes: `${t.stopTimes}ghost,100,0,0\n` }, box, TODAY)).toThrow('not in trips.txt');
    expect(() => makeStops({ ...t, trips: `${t.trips}x,ghost,A\n` }, box, TODAY)).toThrow('route that is not listed');
  });
});

describe('stops', () => {
  it('joins two sides of a street, and keeps far-apart stops with one name separate', () => {
    const { stops, leftOut } = makeStops(tables(), box, TODAY);
    expect(stops.map((s) => [s[0], s[1]])).toEqual([[['100', '101'], 'Grand at Chouteau'], [['200'], 'Grand at Chouteau']]);
    expect(leftOut).toEqual({ outsideArea: 1, noTrips: 0 });
  });

  it('leaves out a stop with no trips at all', () => {
    const t = tables();
    const { stops, leftOut } = makeStops({ ...t, stops: `${t.stops}\n400,EMPTY @ LANE EB,38.55,-90.35` }, box, TODAY);
    expect(stops.some((s) => s[1] === 'Empty at Lane')).toBe(false);
    expect(leftOut.noTrips).toBe(1);
  });

  it('gives buses a number and trains a name', () => {
    const t = tables();
    const { routes } = makeStops({ ...t, trips: `${t.trips}rail,r2,A\n`, stopTimes: `${t.stopTimes}rail,100,0,0\n` }, box, TODAY);
    expect(routes).toEqual(['70 Grand', 'MetroLink Red Line']);
  });
});

describe('the area', () => {
  const { areas } = JSON.parse(readFileSync(join(root, 'scripts/food-near-a-stop/area.json'), 'utf8')) as { areas: Area[] };
  it.each([
    ['City Hall, St. Louis', 38.6275, -90.1996, true],
    ['Clayton, St. Louis County', 38.6426, -90.3237, true],
    ['Florissant, St. Louis County', 38.7892, -90.3226, true],
    ['East St. Louis, Illinois', 38.6245, -90.1507, false],
    ['St. Charles', 38.7881, -90.4974, false],
    ['Arnold, Jefferson County', 38.4328, -90.3776, false],
  ])('%s', (_name, lat, lon, expected) => {
    expect(inArea({ lat, lon }, areas)).toBe(expected);
  });
});

describe('the finished file', () => {
  it('on the site now passes every check and is written the way the job writes it', () => {
    const text = readFileSync(join(root, 'public/data/food-near-a-stop.json'), 'utf8');
    const file = JSON.parse(text) as FoodFile;
    expect(problemsWith(file)).toEqual([]);
    expect(writeFile(file)).toBe(text);
  });

  it('is refused when it is empty, short, or holds a broken record', () => {
    expect(problemsWith(null)).not.toEqual([]);
    expect(problemsWith({ ...madeUpFile(), version: 2 })).toEqual(['The file is version 2, not 1.']);
    expect(problemsWith({ ...madeUpFile(), stores: [] }).join(' ')).toContain('Only 0 stores');
    expect(problemsWith({ ...madeUpFile(), stops: madeUpFile().stops.slice(0, 5) }).join(' ')).toContain('Only 5 stops');
    const twice = madeUpFile();
    twice.stores[1] = twice.stores[0];
    expect(problemsWith(twice)).toEqual(['A store is listed twice.']);
    const noPoint = madeUpFile();
    noPoint.stores[3][6] = 0;
    expect(problemsWith(noPoint).join(' ')).toContain('store record is not complete');
    const badTrips = madeUpFile();
    badTrips.stops[3][3][0][1] = -1;
    expect(problemsWith(badTrips).join(' ')).toContain('stop record is not complete');
    expect(problemsWith({ ...madeUpFile(), storesDate: 'soon' })).toEqual(['storesDate is not a date.']);
  });

  it('is not saved when a list shrinks or grows by more than a fifth, or goes back in time', () => {
    const last = madeUpFile();
    expect(changedTooMuch(madeUpFile(), last)).toEqual([]);
    expect(changedTooMuch(madeUpFile(), null)).toEqual([]);
    expect(changedTooMuch({ ...last, stores: last.stores.slice(0, Math.floor(last.stores.length * 0.79)) }, last)).toHaveLength(1);
    expect(changedTooMuch({ ...last, stops: [...last.stops, ...last.stops.slice(0, 400)] }, last)).toHaveLength(1);
    expect(changedTooMuch({ ...last, storesDate: '2026-01-01' }, last).join(' ')).toContain('older than the last one');
    expect(changedTooMuch({ ...last, madeOn: '2026-01-01' }, last).join(' ')).toContain('dated before');
  });
});

describe('the weekly job', () => {
  const workflow = readFileSync(join(root, '.github/workflows/food-near-a-stop.yml'), 'utf8');
  const job = (name: string) => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z]+:\\n|$)`).exec(workflow)![1];
  it('keeps the permission to write away from installed packages and outside lists', () => {
    expect(workflow).toMatch(/\npermissions: \{\}\n/);
    expect(job('build')).toContain('contents: read');
    expect(job('build')).not.toMatch(/: write/);
    expect(job('save')).toContain('contents: write');
    expect(job('save')).not.toMatch(/npm |build\.ts|curl|npx/);
  });
  it('saves only from main, never from a pull request, and only one file', () => {
    expect(job('save')).toContain("github.event_name != 'pull_request' && github.ref == 'refs/heads/main'");
    expect(job('save').match(/git add .*/g)).toEqual(['git add public/data/food-near-a-stop.json']);
  });
  it('pins every action to one exact version', () => {
    for (const use of workflow.match(/uses: .*/g)!) expect(use).toMatch(/@[0-9a-f]{40} # v\d/);
  });
});

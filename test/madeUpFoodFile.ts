import type { FoodFile, StopRow, StoreRow } from '../src/lib/foodNearStop';

// A made-up file that passes every size check. Real names come first, and the
// filler sits in the far north so it never shows up near them.
export function madeUpFile(): FoodFile {
  const filler = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
  const stores: StoreRow[] = [
    [1, 'Test Supermarket', 0, '10 Grand Blvd', 'St. Louis', '63104', 38.602, -90.3],
    [2, 'Test Corner Shop', 1, '1 Grand Blvd', 'St. Louis', '63104', 38.6005, -90.3],
    [3, 'Test Big Store', 2, '90 Grand Blvd', 'St. Louis', '63104', 38.61, -90.3],
    ...filler(400, (i): StoreRow => [1000 + i, `Filler Store ${i}`, i % 3, `${i} North St`, 'Florissant', '63031', 38.8 + i / 1e4, -90.32]),
  ];
  const stops: StopRow[] = [
    [['100', '101'], 'Grand at Chouteau', [0], [['Northbound', 60, 40, 30], ['Southbound', 61, 41, 31]], 38.6, -90.3],
    [['200'], 'Quiet at Lane', [1], [['Eastbound', 9, 0, 0]], 38.5, -90.55],
    [['300'], 'Grand MetroLink Station', [2], [['', 238, 238, null]], 38.629, -90.236],
    ...filler(1100, (i): StopRow => [[String(5000 + i)], `Filler at Row ${i}`, [1], [['Westbound', 30, 25, 22]], 38.85 + i / 1e5, -90.33]),
  ];
  return {
    version: 1, area: 'Test area', madeOn: '2026-12-25', storesDate: '2026-12-17', scheduleThrough: '2027-03-14',
    kinds: ['Supermarket', 'Convenience Store', 'Super Store'], routes: ['70 Grand', '9 Oakville', 'MetroLink Red Line'], stores, stops,
  };
}

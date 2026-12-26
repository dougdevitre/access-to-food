# Counts trips a second way, from the raw schedule, and compares every stop.
import csv, io, json, collections, zipfile, sys
z = zipfile.ZipFile('/tmp/g.zip'); rows = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), 'utf-8-sig'))
f = json.load(open('public/lists-to-check.json'))
days = {'20270106': 'wednesday', '20270109': 'saturday', '20270110': 'sunday'}
run = {d: {r['service_id'] for r in rows('calendar.txt') if r['start_date'] <= d <= r['end_date'] and r[w] == '1'} for d, w in days.items()}
for r in rows('calendar_dates.txt'):
    if r['date'] in run: (run[r['date']].add if r['exception_type'] == '1' else run[r['date']].discard)(r['service_id'])
print('services', run)
trip = {r['trip_id']: r['service_id'] for r in rows('trips.txt')}
names = {r['stop_id']: r['stop_name'].strip() for r in rows('stops.txt')}
D = {'NB': 'Northbound', 'SB': 'Southbound', 'EB': 'Eastbound', 'WB': 'Westbound'}
place = {n: i for i, s in enumerate(f['stops']) for n in s[0]}
got = collections.defaultdict(set)
for r in rows('stop_times.txt'):
    if r['pickup_type'] == '1' and r['drop_off_type'] == '1': continue
    if r['stop_id'] in place:
        side = D.get(names[r['stop_id']].split()[-1], '')
        got[(place[r['stop_id']], side)].add(r['trip_id'])
bad = n = 0
for i, s in enumerate(f['stops']):
    for side, *trips in s[3]:
        n += 1
        mine = [sum(trip[t] in run[d] for t in got[(i, side)]) for d in days]
        if mine != trips:
            bad += 1
            if bad <= 15: print('differs', s[0], s[1], side, 'file', trips, 'recount', mine)
print('directions compared', n, 'different', bad)

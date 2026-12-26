import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Bus, Info, Link2, Loader2, MapPin, Navigation, Search, Store } from 'lucide-react';
import ExternalLinkButton from '../components/ExternalLinkButton';
import { usePageMeta } from '../lib/usePageMeta';
import {
  DATA_URL, STORES_OLD_AFTER_DAYS, closestStores, daysBetween, findStops, kindLabel, problemsWith, stopByNumber, stopsNear, todayInStLouis,
  type FoodFile, type StopRow, type Trips,
} from '../lib/foodNearStop';

// The person's search, stop and location stay on this device. The one request
// this page makes is for the prepared file, which is the same for everyone.
// The chosen stop goes after the # in the address, which is not sent to the host.

type Loaded = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; file: FoodFile };
type Nearby = { state: 'idle' | 'asking' | 'refused' | 'outside' } | { state: 'found'; stops: Array<{ stop: StopRow; miles: number }> };

/** Farther than this from every stop means the person is outside the area. */
const OUTSIDE_MILES = 3;
/** No store within this distance gets a plain warning. */
const FAR_STORE_MILES = 2;
/** This many trips a day or fewer means long gaps between buses. */
const FEW_TRIPS = 20;

const card = 'bg-white rounded-3xl p-5 sm:p-8 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]';

const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

const milesText = (miles: number) => (miles < 0.1 ? 'Less than 0.1 mile' : `${miles.toFixed(1)} ${miles.toFixed(1) === '1.0' ? 'mile' : 'miles'}`);

const tripsText = (trips: Trips) => (trips === null ? 'Not known' : trips === 0 ? 'No trips' : String(trips));

const routesText = (file: FoodFile, stop: StopRow) => stop[2].map((r) => file.routes[r]).join(', ');

function StopButton({ file, stop, miles, onPick }: { file: FoodFile; stop: StopRow; miles?: number; onPick: (stop: StopRow) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(stop)}
        className="w-full min-h-11 text-left px-4 py-3 rounded-2xl border border-stone-200 bg-white hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 transition-colors"
      >
        <span className="block font-semibold text-stone-800">{stop[1]}</span>
        <span className="block text-sm text-stone-600">
          {miles !== undefined && `${milesText(miles)} away. `}Routes: {routesText(file, stop)}
        </span>
      </button>
    </li>
  );
}

function StopCard({ file, stop, today, moveHere }: { file: FoodFile; stop: StopRow; today: string; moveHere: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const [, name, , sides] = stop;
  const ended = daysBetween(today, file.scheduleThrough) < 0;
  const all = sides.flatMap(([, ...trips]) => trips);
  const few = all.some((t) => t !== null && t <= FEW_TRIPS);
  const noWeekend = sides.every(([, , saturday, sunday]) => saturday === 0 && sunday === 0);

  // Move to the result after a stop is picked, so people using a screen reader
  // or a small phone land on the answer instead of the search box. A person who
  // opens a shared link starts at the top of the page, where 2-1-1 is.
  useEffect(() => {
    setCopied('no');
    if (!moveHere) return;
    heading.current?.focus({ preventScroll: true });
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    heading.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [stop, moveHere]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <section aria-labelledby="stop-name" className={card}>
      <h2 id="stop-name" ref={heading} tabIndex={-1} className="text-2xl font-bold text-stone-800 flex items-start gap-3 focus:outline-none scroll-mt-10">
        <Bus className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
        {name}
      </h2>
      <p className="text-stone-600 font-medium mt-2">Routes: {routesText(file, stop)}</p>

      {ended ? (
        <p className="mt-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm font-medium">
          The schedule we have ended on {longDate(file.scheduleThrough)}, so we are not showing trip counts. Check Metro for current times.
        </p>
      ) : (
        <>
          <table className="w-full mt-5 text-left text-sm sm:text-base">
            <caption className="text-left text-sm font-medium text-stone-600 pb-2">Trips that stop here on a usual day</caption>
            <thead>
              <tr className="text-stone-600 border-b border-stone-200">
                <th scope="col" className="py-2 pr-2 font-semibold">Direction</th>
                <th scope="col" className="py-2 pr-2 font-semibold">Weekday</th>
                <th scope="col" className="py-2 pr-2 font-semibold">Saturday</th>
                <th scope="col" className="py-2 font-semibold">Sunday</th>
              </tr>
            </thead>
            <tbody>
              {sides.map(([direction, ...trips]) => (
                <tr key={direction} className="border-b border-stone-100 text-stone-800">
                  <th scope="row" className="py-2 pr-2 font-medium">{direction || 'All directions'}</th>
                  {trips.map((t, i) => <td key={i} className="py-2 pr-2 font-semibold">{tripsText(t)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {few && (
            <p className="mt-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm font-medium">
              {noWeekend ? 'Nothing stops here on Saturday or Sunday. ' : ''}
              On some days, {FEW_TRIPS} trips or fewer stop here. That can mean a wait of about an hour. Check the times both ways before you go.
            </p>
          )}
        </>
      )}

      <button
        type="button"
        onClick={copyLink}
        className="mt-5 inline-flex min-h-11 items-center gap-2 px-5 rounded-xl bg-stone-100 text-stone-800 font-semibold hover:bg-stone-200 transition-colors"
      >
        <Link2 className="w-4 h-4" aria-hidden="true" /> Copy a link to this stop
      </button>
      <span role="status" className="ml-3 text-sm font-medium text-stone-600">
        {copied === 'yes' && 'Link copied.'}
        {copied === 'failed' && 'We could not copy it. You can copy the address at the top of your browser.'}
      </span>
    </section>
  );
}

function StoreList({ file, stop, today }: { file: FoodFile; stop: StopRow; today: string }) {
  const [all, setAll] = useState(false);
  const stores = useMemo(() => closestStores(file, { lat: stop[4], lon: stop[5] }, { all }), [file, stop, all]);
  const listAge = daysBetween(file.storesDate, today);
  const far = stores.length === 0 || stores[0].miles > FAR_STORE_MILES;

  return (
    <section aria-labelledby="stores-title" className={card}>
      <h2 id="stores-title" className="text-2xl font-bold text-stone-800 flex items-start gap-3">
        <Store className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
        {all ? 'Closest stores that take SNAP' : 'Closest grocery stores that take SNAP'}
      </h2>
      <p className="text-stone-600 font-medium mt-2">Distances are in a straight line from the stop. A real walk is longer.</p>

      <label className="mt-4 flex min-h-11 items-center gap-3 font-medium text-stone-800 cursor-pointer">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="w-5 h-5 shrink-0 accent-emerald-700" />
        Also show convenience stores, farmers markets and other stores
      </label>

      {listAge > STORES_OLD_AFTER_DAYS && (
        <p className="mt-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm font-medium">
          This store list is from {longDate(file.storesDate)}. Some stores may have closed since then.
        </p>
      )}
      {far && (
        <p className="mt-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm font-medium">
          No {all ? 'SNAP store' : 'grocery store'} within {FAR_STORE_MILES} miles of this stop is in this list.
          {stores.length > 0 && ' The closest ones are below.'} For other food help, dial{' '}
          <a href="tel:211" className="font-bold underline">2-1-1</a>.
        </p>
      )}

      <ol className="mt-5 space-y-3">
        {stores.map((s) => (
          <li key={s.id} className="rounded-2xl border border-stone-200 p-4">
            <h3 className="font-bold text-stone-800">{s.name}</h3>
            <p className="text-sm text-stone-600 font-medium">{kindLabel(s.kind)}</p>
            <p className="text-stone-800 mt-1">{s.address}, {s.city}, MO {s.zip}</p>
            <p className="text-emerald-800 font-semibold mt-1">{milesText(s.miles)} from the stop</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 bg-stone-50 border border-stone-200 rounded-2xl p-5">
        <h3 className="font-bold text-stone-800">Before you go</h3>
        <ul className="mt-2 space-y-2 list-disc pl-5 text-stone-700 font-medium text-sm">
          <li>Check that the store is open. This list has no store hours or phone numbers.</li>
          <li>Check the street address too. A few map points in the list may be wrong.</li>
          <li>A store on this list can take SNAP. That does not mean it sells fresh food.</li>
        </ul>
      </div>
    </section>
  );
}

export default function FoodNearStop() {
  usePageMeta('Food Near a Bus Stop');
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [typed, setTyped] = useState('');
  const [nearby, setNearby] = useState<Nearby>({ state: 'idle' });
  const [picked, setPicked] = useState(false);
  const today = todayInStLouis();

  const load = useCallback(async () => {
    setLoaded({ state: 'loading' });
    try {
      const response = await fetch(DATA_URL);
      if (!response.ok) throw new Error(`status ${response.status}`);
      const raw: unknown = await response.json();
      if (problemsWith(raw).length > 0) throw new Error('not usable');
      setLoaded({ state: 'ready', file: raw as FoodFile });
    } catch {
      setLoaded({ state: 'failed' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const file = loaded.state === 'ready' ? loaded.file : null;
  const asked = /^#stop=(\d{1,6})$/.exec(hash)?.[1];
  const stop = file && asked ? stopByNumber(file, asked) : undefined;
  const matches = useMemo(() => (file ? findStops(file, typed) : []), [file, typed]);

  const pick = (chosen: StopRow) => {
    setTyped('');
    setNearby({ state: 'idle' });
    setPicked(true);
    navigate({ hash: `stop=${chosen[0][0]}` });
  };

  const findMe = () => {
    if (!file) return;
    if (!navigator.geolocation) { setNearby({ state: 'refused' }); return; }
    setNearby({ state: 'asking' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const stops = stopsNear(file, { lat: coords.latitude, lon: coords.longitude });
        setNearby(stops[0].miles > OUTSIDE_MILES ? { state: 'outside' } : { state: 'found', stops });
      },
      () => setNearby({ state: 'refused' }),
      { timeout: 15_000, maximumAge: 60_000 },
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-xl flex items-start gap-3">
        <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-rose-800 font-medium">
          <strong>No food for today?</strong> Dial <a href="tel:211" className="font-bold underline whitespace-nowrap">2-1-1</a> and ask for food
          help near you. The places on this page are stores, not free food.
        </p>
      </div>

      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-stone-800">Food near a bus stop</h1>
        <p className="text-stone-600 font-medium mt-2">
          Pick a MetroBus or MetroLink stop to see the closest stores that take SNAP (EBT), and how many trips stop there.
        </p>
      </div>

      {loaded.state === 'loading' && (
        <p role="status" className={`${card} flex items-center gap-3 text-stone-600 font-medium`}>
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" aria-hidden="true" /> Loading stores and stops…
        </p>
      )}

      {loaded.state === 'failed' && (
        <div role="alert" className={card}>
          <h2 className="text-xl font-bold text-stone-800">We could not load the store list.</h2>
          <p className="text-stone-600 font-medium mt-2">
            This does not mean there are no stores near you. For food help, dial{' '}
            <a href="tel:211" className="font-bold underline whitespace-nowrap">2-1-1</a>.
          </p>
          <button type="button" onClick={() => void load()} className="mt-4 min-h-11 px-6 rounded-xl bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-colors">
            Try again
          </button>
        </div>
      )}

      {file && (
        <>
          <div className={card}>
            <label htmlFor="stop-search" className="block font-semibold text-stone-800 mb-2">Find your stop</label>
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" aria-hidden="true" />
              <input
                id="stop-search"
                type="search"
                autoComplete="off"
                value={typed}
                onChange={(e) => { setTyped(e.target.value); setNearby({ state: 'idle' }); }}
                aria-describedby="stop-search-help"
                className="w-full min-h-12 pl-12 pr-4 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <p id="stop-search-help" className="text-sm text-stone-600 font-medium mt-2">
              Type two streets, a station, or the stop number. For example: Grand Chouteau.
            </p>
            <button
              type="button"
              onClick={findMe}
              disabled={nearby.state === 'asking'}
              className="mt-4 inline-flex min-h-11 items-center gap-2 px-5 rounded-xl border border-emerald-700 text-emerald-800 font-semibold hover:bg-emerald-50 transition-colors disabled:opacity-60"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              {nearby.state === 'asking' ? 'Finding you…' : 'Use my location'}
            </button>
            <p className="text-sm text-stone-600 font-medium mt-2">Your location and searches stay on this device.</p>

            <div role="status" className="mt-2 text-sm font-medium text-stone-700">
              {typed.trim() !== '' && (matches.length === 0
                ? 'No stop matches that. Try one street name, or check the spelling.'
                : `${matches.length === 1 ? '1 stop' : `${matches.length} stops`} found.${matches.length === 20 ? ' There may be more. Add the cross street to narrow it down.' : ''}`)}
              {nearby.state === 'refused' && 'We could not get your location. Type a street name instead.'}
              {nearby.state === 'outside' && 'You seem to be outside the area this page covers: the City of St. Louis and St. Louis County, Missouri.'}
              {nearby.state === 'found' && 'These are the closest stops.'}
            </div>

            {typed.trim() !== '' && matches.length > 0 && (
              <ul className="mt-3 space-y-2">
                {matches.map((m) => <StopButton key={m[0][0]} file={file} stop={m} onPick={pick} />)}
              </ul>
            )}
            {nearby.state === 'found' && (
              <ul className="mt-3 space-y-2">
                {nearby.stops.map(({ stop: s, miles }) => <StopButton key={s[0][0]} file={file} stop={s} miles={miles} onPick={pick} />)}
              </ul>
            )}
          </div>

          {asked && !stop && (
            <p role="alert" className={`${card} text-stone-700 font-medium flex items-start gap-3`}>
              <MapPin className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              Stop {asked} is not in our list. It may have moved, or it may be outside St. Louis City and County. Search for it above.
            </p>
          )}

          {stop && (
            <>
              <StopCard file={file} stop={stop} today={today} moveHere={picked} />
              <StoreList file={file} stop={stop} today={today} />
            </>
          )}

          <section aria-labelledby="about-lists" className="text-sm text-stone-600 font-medium px-1 space-y-2">
            <h2 id="about-lists" className="font-bold text-stone-800 flex items-center gap-2">
              <Info className="w-4 h-4" aria-hidden="true" /> About these lists
            </h2>
            <p>This page covers the City of St. Louis and St. Louis County, Missouri. It does not cover Illinois.</p>
            <p>
              <strong>Stores:</strong> Source: USDA Food and Nutrition Administration, SNAP Retailer Locator. USDA last changed the list on{' '}
              {longDate(file.storesDate)}. We read it on {longDate(file.madeOn)}.
            </p>
            <p>
              <strong>Stops and trips:</strong> Schedule data: Metro Transit, St. Louis. Not affiliated with or endorsed by Metro. The schedule
              runs through {longDate(file.scheduleThrough)}. A usual day is the most common count over the four weeks after we read it, so holidays can differ.
            </p>
            <ExternalLinkButton href="https://www.metrostlouis.org/">Check bus and train times with Metro</ExternalLinkButton>
          </section>
        </>
      )}
    </div>
  );
}

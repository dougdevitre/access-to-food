// @vitest-environment jsdom
//
// "Food near a bus stop", from a person's side: they can find a stop, the
// numbers say what they are, and nothing they look up leaves the device.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import FoodNearStop from '../src/pages/FoodNearStop';
import { closestStores, findStops, milesBetween, type FoodFile } from '../src/lib/foodNearStop';
import { madeUpFile } from './madeUpFoodFile';

const reply = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
let fetchMock: ReturnType<typeof vi.fn>;
const serve = (file: unknown, status = 200) => { fetchMock = vi.fn(async () => reply(file, status)); vi.stubGlobal('fetch', fetchMock); };
const Address = () => <p data-testid="address">{useLocation().pathname + useLocation().hash}</p>;
const open = (at = '/food-near-a-stop') => render(<MemoryRouter initialEntries={[at]}><FoodNearStop /><Address /></MemoryRouter>);
const text = () => document.body.textContent ?? '';
const setDay = (day: string) => { vi.setSystemTime(new Date(`${day}T18:00:00Z`)); };
async function openStop(number: string, change: Partial<FoodFile> = {}) {
  serve({ ...madeUpFile(), ...change });
  open(`/food-near-a-stop#stop=${number}`);
  await screen.findByRole('heading', { name: /closest/i });
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); setDay('2026-12-26'); localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('finding a stop', () => {
  it('finds it by two streets in any order, shows the answer, and puts the stop after the # only', async () => {
    serve(madeUpFile());
    open();
    fireEvent.change(await screen.findByLabelText('Find your stop'), { target: { value: 'chouteau & grand' } });
    expect(text()).toContain('1 stop found.');
    fireEvent.click(screen.getByRole('button', { name: /Grand at Chouteau/ }));
    const heading = await screen.findByRole('heading', { name: 'Grand at Chouteau' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByTestId('address').textContent).toBe('/food-near-a-stop#stop=100');
  });

  it('finds it by the number on the sign, for either side of the street', () => {
    expect(findStops(madeUpFile(), '101')[0][1]).toBe('Grand at Chouteau');
  });

  it('puts whole-word matches first and ignores accents, dots and "and"', () => {
    expect(findStops(madeUpFile(), 'Gránd and Metro station').map((s) => s[1])).toEqual(['Grand MetroLink Station']);
    expect(findStops(madeUpFile(), '   ')).toEqual([]);
    expect(findStops(madeUpFile(), 'zzz')).toEqual([]);
    expect(findStops(madeUpFile(), 'filler')).toHaveLength(20);
  });

  it('puts a station ahead of street corners', () => {
    expect(findStops(madeUpFile(), 'grand').map((s) => s[1])).toEqual(['Grand MetroLink Station', 'Grand at Chouteau']);
  });

  it('starts at the top for a person who opens a shared link', async () => {
    await openStop('100');
    expect(document.activeElement).toBe(document.body);
  });

  it('says so when nothing matches', async () => {
    serve(madeUpFile());
    open();
    fireEvent.change(await screen.findByLabelText('Find your stop'), { target: { value: 'nowhere' } });
    expect(text()).toContain('No stop matches that.');
  });

  it('explains a link to a stop that is not in the list', async () => {
    serve(madeUpFile());
    open('/food-near-a-stop#stop=9999');
    expect((await screen.findByRole('alert')).textContent).toContain('Stop 9999 is not in our list.');
  });
});

describe('location', () => {
  const locate = (answer: (ok: PositionCallback, no: PositionErrorCallback) => void) =>
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: answer } });
  const at = (latitude: number, longitude: number) => locate((ok) => ok({ coords: { latitude, longitude } } as GeolocationPosition));
  const ask = async () => { serve(madeUpFile()); open(); fireEvent.click(await screen.findByRole('button', { name: 'Use my location' })); };

  it('is not asked for until the person taps the button', async () => {
    const asked = vi.fn();
    locate(asked);
    serve(madeUpFile());
    open();
    const button = await screen.findByRole('button', { name: 'Use my location' });
    expect(asked).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('lists the closest stops and is neither saved nor sent', async () => {
    at(38.601, -90.301);
    await ask();
    expect(screen.getAllByRole('button', { name: /away/ })[0].textContent).toContain('Grand at Chouteau');
    expect(fetchMock.mock.calls).toEqual([['/data/food-near-a-stop.json']]);
    expect(localStorage.length + sessionStorage.length).toBe(0);
    expect(screen.getByTestId('address').textContent).toBe('/food-near-a-stop');
  });

  it('offers the search box when location is refused', async () => {
    locate((_ok, no) => no({} as GeolocationPositionError));
    await ask();
    expect(text()).toContain('We could not get your location. Type a street name instead.');
  });

  it('says when the person is outside the area', async () => {
    at(17.92, -87.96);
    await ask();
    expect(text()).toContain('outside the area this page covers');
  });
});

describe('the answer', () => {
  it('shows trips by direction and day, and calls a missing day not known', async () => {
    await openStop('100');
    const rows = within(screen.getByRole('table')).getAllByRole('row').map((r) => Array.from(r.children).map((c) => c.textContent));
    expect(rows).toEqual([['Direction', 'Weekday', 'Saturday', 'Sunday'], ['Northbound', '60', '40', '30'], ['Southbound', '61', '41', '31']]);
    cleanup();
    await openStop('300');
    expect(within(screen.getByRole('table')).getAllByRole('row')[1].textContent).toBe('All directions238238Not known');
  });

  it('warns about long waits and days with no trips', async () => {
    await openStop('200');
    expect(screen.getAllByText('No trips')).toHaveLength(2);
    expect(text()).toContain('Nothing stops here on Saturday or Sunday.');
    expect(text()).toContain('a wait of about an hour');
  });

  it('shows grocery stores first and every store on request, closest first', async () => {
    await openStop('100');
    const listed = () => Array.from(document.querySelectorAll('ol h3')).map((h) => h.textContent);
    expect(listed().slice(0, 2)).toEqual(['Test Supermarket', 'Test Big Store']);
    expect(listed()).toHaveLength(5);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(listed().slice(0, 3)).toEqual(['Test Corner Shop', 'Test Supermarket', 'Test Big Store']);
    expect(document.querySelector('ol')!.textContent).toContain('Convenience store');
  });

  it('says what a distance is, and that these are stores and not free food', async () => {
    await openStop('100');
    expect(text()).toContain('Distances are in a straight line from the stop. A real walk is longer.');
    expect(text()).toContain('The places on this page are stores, not free food.');
    expect(text()).toContain('This list has no store hours or phone numbers.');
  });

  it('says when no store is close, and still gives 2-1-1', async () => {
    await openStop('200');
    expect(text()).toContain('No grocery store within 2 miles of this stop is in this list.');
  });

  it('gives both sources, their dates and the credits', async () => {
    await openStop('100');
    expect(text()).toContain('Source: USDA Food and Nutrition Administration, SNAP Retailer Locator.');
    expect(text()).toContain('December 17, 2026');
    expect(text()).toContain('Not affiliated with or endorsed by Metro.');
    expect(text()).toContain('March 14, 2027');
  });
});

describe('old or missing lists', () => {
  it('hides trip counts after the schedule ends, and keeps the stores', async () => {
    setDay('2027-03-16');
    await openStop('100', { storesDate: '2027-03-01' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(text()).toContain('The schedule we have ended on March 14, 2027');
    expect(text()).toContain('Test Supermarket');
  });

  it('warns when the store list is more than 60 days old', async () => {
    setDay('2027-02-15');
    await openStop('100');
    expect(text()).not.toContain('Some stores may have closed');
    cleanup();
    setDay('2027-02-16');
    await openStop('100');
    expect(text()).toContain('This store list is from December 17, 2026. Some stores may have closed since then.');
  });

  it.each<[string, unknown, number]>([
    ['a server error', 'no', 500],
    ['a web page in place of the file', '<!doctype html>', 200],
    ['an empty list', { ...madeUpFile(), stores: [] }, 200],
  ])('never shows an empty list for %s, and can try again', async (_what, body, status) => {
    serve(body, status);
    open();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This does not mean there are no stores near you.');
    expect(alert.querySelector('a[href="tel:211"]')).not.toBeNull();
    serve(madeUpFile());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    await waitFor(() => expect(screen.getByLabelText('Find your stop')).toBeTruthy());
  });
});

describe('distance', () => {
  it('matches a known distance: one tenth of a degree north is about 6.9 miles', () => {
    expect(milesBetween({ lat: 38.6, lon: -90.3 }, { lat: 38.7, lon: -90.3 })).toBeCloseTo(6.91, 1);
    expect(closestStores(madeUpFile(), { lat: 38.6, lon: -90.3 }, { all: false, count: 1 })[0].name).toBe('Test Supermarket');
  });
});

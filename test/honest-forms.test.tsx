// @vitest-environment jsdom
//
// This site once told people "our SNAP team will call you back" and sent the
// request nowhere. These tests keep pages from saying that something was sent,
// saved, paid or recorded when nothing was, and keep the SNAP limits current.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ComponentType } from 'react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Home from '../src/pages/Home';
import NeedFood from '../src/pages/NeedFood';
import Pantries from '../src/pages/Pantries';
import Events from '../src/pages/Events';
import Volunteer from '../src/pages/Volunteer';
import Donate from '../src/pages/Donate';
import SupportNotice from '../src/components/SupportNotice';
import Snap from '../src/pages/Snap';
import Resources from '../src/pages/Resources';
import CommandCenter from '../src/pages/CommandCenter';
import { SNAP_LIMITS, checkIncome, grossLimit } from '../src/lib/snapLimits';

const show = (Page: ComponentType) => render(<MemoryRouter><Page /></MemoryRouter>);
const pageText = () => document.body.textContent ?? '';
const IN_RANGE = new Date('2026-12-25T18:00:00Z');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ['Date'], now: IN_RANGE });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('no page claims what the site cannot do', () => {
  const root = join(__dirname, '..');
  const files = [
    ...readdirSync(join(root, 'src/pages')).map((f) => join(root, 'src/pages', f)),
    ...readdirSync(join(root, 'src/components')).map((f) => join(root, 'src/components', f)),
    join(root, 'api/assistant.ts'),
  ];
  const banned: Array<[string, RegExp]> = [
    ['a call back', /will call you back|request received|business day/i],
    ['a payment', /thank you for your gift|receipt will be sent|donation recorded/i],
    ['a real sign-up', /successfully signed up|hours logged|reminder set/i],
    ['a team or partners of its own', /\bour (dedicated |snap )?(team|partners?|partner agenc)/i],
    ['a promise about what a gift buys', /\$6 in food/i],
    ['an office of its own', /access-to-food HQ/i],
    ['a pantry that is open now', /open right now/i],
    ['live numbers', /real-time/i],
  ];
  for (const [what, pattern] of banned) {
    it(`never claims ${what}`, () => {
      const hits = files.filter((f) => pattern.test(readFileSync(f, 'utf8')));
      expect(hits).toEqual([]);
    });
  }
});

describe('SNAP Help', () => {
  it('has no form that asks for a name or phone number', () => {
    show(Snap);
    expect(document.querySelector('form')).toBeNull();
    expect(document.querySelector('input[type="tel"], input[type="text"], input[type="email"]')).toBeNull();
  });

  it('gives the state phone line and names the Foodbank as separate', () => {
    show(Snap);
    expect(document.querySelector('a[href="tel:+18553734636"]')).not.toBeNull();
    expect(document.querySelector('a[href="tel:+13142926262"]')).not.toBeNull();
    expect(pageText()).toContain('A separate organization, not part of this website.');
    expect(pageText()).toContain('This website cannot take your application or call you back.');
  });

  it('tells a person who used the old form that nothing was sent, until they close it', () => {
    localStorage.setItem('snap.callbackSubmitted', 'true');
    show(Snap);
    expect(pageText()).toContain('Your call-back request was not sent.');
    fireEvent.click(screen.getByRole('button', { name: 'OK, got it' }));
    expect(pageText()).not.toContain('was not sent');
    expect(localStorage.getItem('snap.callbackSubmitted')).toBeNull();
  });

  it('shows no correction to anyone else', () => {
    localStorage.setItem('snap.callbackSubmitted', 'false');
    show(Snap);
    expect(pageText()).not.toContain('was not sent');
  });

  it('answers the case the old limits got wrong', () => {
    show(Snap);
    fireEvent.change(screen.getByLabelText('Monthly income before taxes'), { target: { value: '1700' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check My Income' }));
    expect(screen.getByRole('status').textContent).toContain('You may qualify.');
    expect(screen.getByRole('status').textContent).toContain('$1,729');
  });

  it('does not tell a person above the limit that they cannot get SNAP', () => {
    show(Snap);
    fireEvent.change(screen.getByLabelText('Monthly income before taxes'), { target: { value: '1800' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check My Income' }));
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).toContain('still worth asking');
    expect(text).toContain('Call the state to be sure.');
  });
});

describe('SNAP limits', () => {
  it('match the state list for October 2026 to September 2027', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(grossLimit)).toEqual([1729, 2345, 2960, 3575, 4191, 4806, 5421, 6037]);
    expect(grossLimit(10)).toBe(6037 + 2 * 616);
  });

  it('count income equal to the limit as not above it', () => {
    expect(checkIncome(1, 1729, IN_RANGE)).toEqual({ status: 'at_or_below', limit: 1729 });
    expect(checkIncome(1, 1729.01, IN_RANGE).status).toBe('above');
    expect(checkIncome(1, 0, IN_RANGE).status).toBe('at_or_below');
  });

  it('stop answering once they expire, by the St. Louis date', () => {
    expect(SNAP_LIMITS.through).toBe('2027-09-30');
    expect(checkIncome(1, 1000, new Date('2027-10-01T04:59:00Z')).status).toBe('at_or_below');
    expect(checkIncome(1, 1000, new Date('2027-10-01T05:01:00Z')).status).toBe('limits_out_of_date');
  });

  it('refuse a number that makes no sense', () => {
    expect(checkIncome(1, -5, IN_RANGE).status).toBe('not_a_number');
    expect(checkIncome(1, Number.NaN, IN_RANGE).status).toBe('not_a_number');
    expect(checkIncome(0, 100, IN_RANGE).status).toBe('not_a_number');
  });
});

describe('Donate', () => {
  it('takes nothing: no pay button, no form, no photo', () => {
    show(Donate);
    expect(document.querySelector('form, input[type="file"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /donate/i })).toBeNull();
    expect(pageText()).toContain('This website does not collect food, or money for food.');
  });

  it('says that the support links do not buy food', () => {
    show(Donate);
    expect(pageText()).toContain('They help pay for building this website. They do not buy food.');
  });

  it('corrects a food donation logged before', () => {
    localStorage.setItem('donate.foodLogged', 'true');
    show(Donate);
    expect(pageText()).toContain('was not sent to anyone');
  });

  it('keeps the food drive calculator working', () => {
    show(Donate);
    fireEvent.change(screen.getByLabelText('Number of Participants'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Items per Participant'), { target: { value: '3' } });
    expect(pageText()).toContain('120');
  });
});

describe('the support links on every page', () => {
  it('say that the site is free before they mention money, and never call it a donation', () => {
    show(SupportNotice);
    expect(pageText()).toMatch(/^This site is free, and you never have to pay to use it\./);
    expect(pageText()).not.toMatch(/donat|gift|tax/i);
  });

  it('go to the right two accounts, and do not tell them which page the person was on', () => {
    show(SupportNotice);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://venmo.com/u/dougdevitre',
      'https://cash.app/$DouglasDevitre',
    ]);
    for (const a of links) {
      expect(a.getAttribute('rel')).toContain('noreferrer');
      expect(a.textContent).toContain('(opens in a new tab)');
    }
  });

  it('are in the layout that every page uses', () => {
    expect(readFileSync(join(__dirname, '../src/components/Layout.tsx'), 'utf8')).toContain('<SupportNotice />');
  });
});

describe('Volunteer', () => {
  it('puts real places before the demo and labels the demo', () => {
    show(Volunteer);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Volunteer for real', 'Demo: shift sign-up']);
    expect(pageText()).toContain('These are sample shifts, not real ones.');
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it('says no organization was told when someone tries sign-up', () => {
    show(Volunteer);
    fireEvent.click(screen.getAllByRole('button', { name: /try sign-up/i })[0]);
    expect(screen.getByRole('status').textContent).toContain('No organization was told.');
  });

  it('corrects shifts signed up for before', () => {
    localStorage.setItem('volunteer.myShifts', '["1"]');
    show(Volunteer);
    expect(pageText()).toContain('The shifts you signed up for here were not real.');
  });
});

describe('people who need food', () => {
  it.each([['Today / Right Now'], ['In the next few days']])('are never sent to sample lists (%s)', (choice) => {
    show(NeedFood);
    fireEvent.click(screen.getByText(choice));
    const links = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).not.toContain('/pantries');
    expect(links).not.toContain('/events');
    expect(links).toContain('https://stlfoodbank.org/find-food/pantry-locations/');
  });

  it('see 2-1-1 first and stores last when they need food today', () => {
    show(NeedFood);
    fireEvent.click(screen.getByText('Today / Right Now'));
    const options = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(options[0]).toBe('Call United Way 211');
    expect(options.at(-1)).toBe('Have SNAP? Find Stores Near a Bus Stop');
  });

  it.each([['Today / Right Now'], ['In the next few days']])('can reach stores near a bus stop, and are told they are not free food (%s)', (choice) => {
    show(NeedFood);
    fireEvent.click(screen.getByText(choice));
    const card = document.querySelector('a[href="/food-near-a-stop"]');
    expect(card?.textContent).toContain('These are stores, not free food.');
  });

  it('can reach stores near a bus stop from SNAP Help', () => {
    show(Snap);
    expect(document.querySelector('a[href="/food-near-a-stop"]')?.textContent).toContain('Already have SNAP?');
  });
});

describe('sample data is labeled', () => {
  it.each<[string, ComponentType, string]>([
    ['Food Pantries', Pantries, 'These are sample listings, not real agencies.'],
    ['Food Events', Events, 'These are sample events, not real distributions.'],
    ['Command Center', CommandCenter, 'Everything on this page is sample data.'],
  ])('%s says so and gives 2-1-1', (_name, Page, label) => {
    show(Page);
    expect(pageText()).toContain(label);
    expect(document.querySelector('a[href="tel:211"]')).not.toBeNull();
  });

  it('the Command Center puts no made-up score next to a real place', () => {
    show(CommandCenter);
    expect(pageText()).not.toMatch(/\b63\d{3}\b|JeffVanderLou|The Ville\d|Penrose|Hyde Park/);
  });
});

describe('Home and Resources', () => {
  it('render and stay honest about what the site does', () => {
    show(Home);
    fireEvent.click(screen.getByRole('button', { name: 'I Want to Help' }));
    expect(pageText()).toContain('This website does not collect food, or money for food, and it does not sign up volunteers.');
    cleanup();
    show(Resources);
    expect(pageText()).toContain('A separate food bank');
  });
});

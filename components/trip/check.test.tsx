import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import { checkTrip, type TripCheck } from '@/lib/domain/check';
import type { TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const BASE = '/api/v1/trips/t1';
const TRIP = testTrip([
  ['rome', 'Rome', 4, [
    testActivity('a', 'Forum', { startTime: '10:00', durationMin: 120, source: 'geoapify' }),
    testActivity('b', 'Museum', { startTime: '11:00', durationMin: 60 }),
  ]],
  ['milan', 'Milan', 3],
]);

/** As the server would answer. */
function check(trip: TripView, dismissed: string[] = [], hours = new Map<string, string>()): TripCheck {
  const { findings, notChecked } = checkTrip(trip, { hours, holidays: new Map([['IT', [{ date: '2027-03-03', name: 'Feast' }]]]), incompleteHolidays: new Set() });
  return { findings: findings.map((finding) => ({ ...finding, dismissed: dismissed.includes(finding.key) })), notChecked };
}

async function open(routes: Parameters<typeof fakeServer>[0], trip = TRIP) {
  window.history.replaceState(null, '', '/trips/t1?tab=check');
  const sent = fakeServer({ [`GET ${BASE}`]: () => trip, ...routes }, ME);
  show(<TripPage id="t1" />);
  await screen.findByRole('heading', { level: 1, name: 'Spring' });
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  return sent;
}
const row = (text: RegExp) => within(screen.getByText(text).closest('li')!);

describe('the check of a trip', () => {
  it('lists the worst first, with the day and the way to it', async () => {
    await open({ [`GET ${BASE}/check`]: () => check(TRIP, [], new Map([['b', 'Tu-Su 09:00-17:00']])) });
    expect(screen.getByText('2 problems and 1 warning. Start at the top.')).toBeInTheDocument();
    const levels = screen.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent);
    expect(levels).toEqual(['Cannot work as planned', 'Take another look', 'Good to know', 'Checked', 'Not checked']);
    const clash = row(/“Museum” starts at 11:00, before “Forum” is over/);
    expect(clash.getByText('Day 1 · Mon, Mar 1')).toBeInTheDocument();
    expect(clash.getByRole('link', { name: 'Open the activity' })).toHaveAttribute('href', '/trips/t1?tab=itinerary#activity-b');
    expect(row(/“Museum” seems to be closed then. Opening hours: Tu-Su 09:00-17:00/)).toBeDefined();
    expect(row(/2 nights have no city yet/).getByRole('link')).toHaveAttribute('href', '/trips/t1?tab=destinations');
    expect(row(/3 full days in Rome have nothing planned/).getByRole('link')).toHaveAttribute('href', '/trips/t1?tab=activities&stop=s-rome&day=1');
    expect(row(/no departure or arrival time/).getByRole('link')).toHaveAttribute('href', '/trips/t1?tab=destinations#leg-s-rome');
    expect(screen.getByText(/Feast is a public holiday in Italy/)).toBeInTheDocument();
    expect(screen.getByText(/Powered by Geoapify/)).toBeInTheDocument();
  });

  it('never claims to know the entry rules', async () => {
    await open({ [`GET ${BASE}/check`]: () => check(TRIP) });
    const entry = within(screen.getByRole('region', { name: 'Visas and entry rules' }));
    expect(entry.getByText('Entry rules for Italy: not checked')).toBeInTheDocument();
    expect(entry.getByRole('link', { name: 'United Kingdom' })).toHaveAttribute('href', 'https://www.gov.uk/foreign-travel-advice');
  });

  it('a clean trip says what was checked and what was not', async () => {
    const plan = [0, 1, 2, 3].map((day) => testActivity(`d${day}`, 'Walk', { dayOffset: day }));
    const clean = testTrip([['rome', 'Rome', 3, plan]], { endDate: '2027-03-04', unplannedNights: 0 });
    await open({ [`GET ${BASE}/check`]: () => check(clean) }, clean);
    expect(screen.getByText(/We found nothing that stands in the way/)).toBeInTheDocument();
    const scope = within(screen.getByRole('region', { name: 'What was checked' }));
    expect(scope.getByText('Days in the Schengen area')).toBeInTheDocument();
    expect(scope.getByText(/Opening hours of 4 planned activities: unknown/)).toBeInTheDocument();
    expect(scope.getByText('Visas and entry rules')).toBeInTheDocument();
  });

  it('does not call a trip clean when its problems and warnings are only dismissed', async () => {
    const all = check(TRIP).findings.filter(({ level }) => level !== 'note').map(({ key }) => key);
    await open({ [`GET ${BASE}/check`]: () => check(TRIP, all) });
    expect(screen.queryByText(/nothing that stands in the way/)).toBeNull();
    expect(screen.getByText(/1 problem and 1 warning were dismissed and are listed at the end/)).toBeInTheDocument();
  });

  it('says that holidays are only partly checked', async () => {
    const some = check(TRIP);
    const notChecked = { ...some.notChecked, incompleteHolidays: ['India', 'Thailand'] };
    await open({ [`GET ${BASE}/check`]: () => ({ ...some, notChecked }) });
    const scope = within(screen.getByRole('region', { name: 'What was checked' }));
    expect(scope.getByText('National public holidays, except in the countries listed as not checked')).toBeInTheDocument();
    expect(scope.queryByText('National public holidays')).toBeNull();
    expect(scope.getByText(/Some public holidays in India, Thailand: our list is incomplete/)).toBeInTheDocument();
  });

  it('dismisses a finding, and shows it again', async () => {
    let [version, dismissed]: [number, string[]] = [1, []];
    const now = () => ({ ...TRIP, version });
    const sent = await open({
      [`GET ${BASE}`]: now,
      [`GET ${BASE}/check`]: () => check(TRIP, dismissed),
      [`PUT ${BASE}/check/dismissed`]: ({ body }) => {
        const { key, dismissed: isDismissed } = body as { key: string; dismissed: boolean };
        [version, dismissed] = [version + 1, isDismissed ? [key] : []];
        return now();
      },
    });
    await userEvent.click(row(/2 nights have no city yet/).getByRole('button', { name: 'Dismiss' }));
    await userEvent.click(await screen.findByText('Dismissed (1)'));
    expect(screen.queryByRole('heading', { name: 'Take another look' })).toBeNull();
    await userEvent.click(row(/2 nights have no city yet/).getByRole('button', { name: 'Show again' }));
    expect(await screen.findByRole('heading', { name: 'Take another look' })).toBeInTheDocument();
    expect(screen.queryByText(/^Dismissed/)).toBeNull();
    expect(sentTo(sent, `PUT ${BASE}/check/dismissed`).map(({ body }) => body)).toEqual([
      { version: 1, key: 'unplannedNights:2', dismissed: true },
      { version: 2, key: 'unplannedNights:2', dismissed: false },
    ]);
  });

  it('says so when it cannot be loaded', async () => {
    await open({ [`GET ${BASE}/check`]: () => refused('INTERNAL', 400) });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again/);
  });
});

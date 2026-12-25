import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { navigation } from '@/lib/client/testNavigation';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { addDays, todayLocal } from '@/lib/domain/dates';
import type { TripSummary } from '@/lib/domain/types';
import { Dashboard } from './Dashboard';
import { NewTrip } from './NewTrip';
import { TripList } from './TripList';

const city = (key: string, name: string, countryName = 'Italy') => ({
  key, name, admin: '', countryName, countryCode: 'IT', region: 'Europe', lat: 0, lng: 0, imageUrl: null, imageCredit: null,
  description: `About ${name}`, costLevel: 'moderate', dailyCostInr: 6000, popularity: 50,
});
const ROME = city('rome', 'Rome');
const PARIS = city('paris', 'Paris', 'France');

const today = todayLocal();
const trip = (id: string, title: string, startDate: string, endDate: string, more: Partial<TripSummary> = {}): TripSummary => ({
  id, title, startDate, endDate, coverUrl: null, travellers: 1, currency: 'EUR', targetMinor: null, totalMinor: 100_000, unpricedActivities: 0,
  isPublic: false, version: 3, role: 'owner', memberCount: 1, cities: [ROME], ...more,
});

const push = navigation.useRouter().push;
const goTo = vi.fn();
beforeEach(() => {
  push.mockReset();
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** The clock of the traveller's computer. Only the date is pretended, so that waiting still works. */
const clock = (zone: string, now: string) => {
  vi.stubEnv('TZ', zone);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('new trip', () => {
  const at = (path: string) => window.history.replaceState(null, '', path);
  const cities = {
    'GET /api/v1/cities': () => [ROME, PARIS],
    'GET /api/v1/cities/rome': () => ROME,
  };
  beforeEach(() => at('/trips/new'));
  const open = async () => {
    show(<NewTrip />);
    return screen.findByLabelText('Name of the trip');
  };
  const POST = 'POST /api/v1/trips';
  const bodies = (sent: ReturnType<typeof fakeServer>) => sentTo(sent, POST).map(({ body }) => body as Record<string, unknown>);

  it('defect 18: starts with an empty name and dates 30 days ahead for 7 nights', async () => {
    fakeServer(cities, ME);
    expect(await open()).toHaveValue('');
    expect(screen.getByLabelText('Start date')).toHaveValue(addDays(today, 30));
    expect(screen.getByLabelText('End date')).toHaveValue(addDays(today, 37));
    expect(screen.getByLabelText('Travellers')).toHaveValue(1);
    expect(screen.getByLabelText('Currency')).toHaveValue('EUR');
    expect(screen.getByLabelText('Target budget (optional)')).toHaveValue('');
  });

  it('starts with the dates, budget and city of the address', async () => {
    at('/trips/new?city=rome&start=2031-05-01&end=2031-05-07&budget=2500');
    fakeServer(cities, ME);
    await open();
    expect(screen.getByLabelText('Start date')).toHaveValue('2031-05-01');
    expect(screen.getByLabelText('End date')).toHaveValue('2031-05-07');
    expect(screen.getByLabelText('Target budget (optional)')).toHaveValue('2500');
    expect(screen.getByRole('button', { name: /Remove Rome/ })).toBeInTheDocument();
  });

  it.each([
    ['America/Los_Angeles', '2027-03-02T07:30:00Z'],
    ['Pacific/Auckland', '2027-02-28T11:01:00Z'],
  ])('counts the 30 days from the date in %s near midnight', async (zone, now) => {
    clock(zone, now);
    fakeServer(cities, ME);
    await open();
    expect(screen.getByLabelText('Start date')).toHaveValue('2027-03-31');
  });

  it('sends what was filled in once, however often Create is pressed, and opens the trip', async () => {
    const sent = fakeServer({ ...cities, [POST]: () => ({ id: 't9' }) }, ME);
    await userEvent.type(await open(), 'Rome & friends 🍕');
    fireEvent.change(screen.getByLabelText('Travellers'), { target: { value: '3' } });
    await userEvent.type(screen.getByLabelText('Target budget (optional)'), '1,200.50');
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Bring{enter}shoes');
    await userEvent.click(await screen.findByRole('button', { name: /Rome/ }));
    await userEvent.click(button(/Paris/));
    await userEvent.dblClick(button('Create trip'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/trips/t9'));
    expect(bodies(sent)).toEqual([
      {
        title: 'Rome & friends 🍕',
        startDate: addDays(today, 30),
        endDate: addDays(today, 37),
        travellers: 3,
        currency: 'EUR',
        targetMinor: 120_050,
        note: 'Bring\nshoes',
        coverUrl: null,
        stops: [{ cityKey: 'rome', nights: 4 }, { cityKey: 'paris', nights: 3 }],
        clientToken: expect.stringMatching(/^[0-9a-f-]{36}$/),
      },
    ]);
  });

  it('sends the same token again after a lost connection', async () => {
    let online = false;
    const sent = fakeServer(
      {
        ...cities,
        [POST]: () => {
          if (online) return { id: 't9' };
          throw new TypeError('Failed to fetch');
        },
      },
      ME,
    );
    await userEvent.type(await open(), 'Rome');
    await userEvent.click(button('Create trip'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection');
    online = true;
    await userEvent.click(button('Create trip'));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [first, second] = bodies(sent);
    expect(second).toEqual(first);
  });

  it('keeps the length when the start moves, and shows refusals beside their fields', async () => {
    const issues = [{ path: 'endDate', code: 'before_start' }, { path: 'coverUrl', code: 'invalid_union' }];
    fakeServer({ ...cities, [POST]: () => refused('BAD_INPUT', 400, { issues }) }, ME);
    await userEvent.type(await open(), 'Rome');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2028-02-25' } });
    expect(screen.getByLabelText('End date')).toHaveValue('2028-03-03');
    await userEvent.click(button('Create trip'));
    await waitFor(() => expect(screen.getByLabelText('End date')).toHaveAccessibleDescription(/before the start/));
    expect(screen.getByLabelText('Picture (optional)')).toHaveAccessibleDescription(/https:\/\//);
    expect(screen.getByLabelText('Name of the trip')).toHaveValue('Rome');
  });

  it('refuses a budget it cannot read, without asking the server', async () => {
    const sent = fakeServer(cities, ME);
    await userEvent.type(await open(), 'Rome');
    await userEvent.type(screen.getByLabelText('Target budget (optional)'), 'a lot');
    await userEvent.click(button('Create trip'));
    await waitFor(() => expect(screen.getByLabelText('Target budget (optional)')).toHaveAccessibleDescription(/1,200.50/));
    expect(bodies(sent)).toHaveLength(0);
  });

  it('starts with the city it was opened for, and lets it be removed', async () => {
    at('/trips/new?city=rome');
    fakeServer(cities, ME);
    await open();
    const route = screen.getByRole('list', { name: 'Your route' });
    expect(route).toHaveTextContent('Rome');
    expect(route).toHaveTextContent('7 nights');
    await userEvent.click(button('Remove Rome'));
    expect(screen.queryByRole('list', { name: 'Your route' })).not.toBeInTheDocument();
  });

  it('opens without a city that does not exist, and says so', async () => {
    at('/trips/new?city=atlantis');
    fakeServer(cities, ME);
    await open();
    expect(screen.getByText(/could not be loaded. Choose your cities/)).toBeInTheDocument();
  });

  it('does not create the trip when Enter is pressed in the city search', async () => {
    const sent = fakeServer({ ...cities, [POST]: () => ({ id: 't9' }) }, ME);
    await userEvent.type(await open(), 'Rome');
    await userEvent.type(screen.getByLabelText('Find a city'), 'par{enter}');
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(bodies(sent)).toHaveLength(0);
  });

  it('gives back what was typed after a login that had ended', async () => {
    fakeServer({ ...cities, [POST]: () => refused('LOGIN_REQUIRED', 401) }, ME);
    const first = show(<NewTrip />);
    await userEvent.type(await screen.findByLabelText('Name of the trip'), 'Rome');
    await userEvent.click(await screen.findByRole('button', { name: /Paris/ }));
    await userEvent.click(button('Create trip'));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Ftrips%2Fnew'));
    first.unmount();
    expect(await open()).toHaveValue('Rome');
    expect(screen.getByText(/You were logged out before/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Your route' })).toHaveTextContent('Paris');
  });
});

describe('dashboard', () => {
  const routes = (trips: unknown) => ({ 'GET /api/v1/trips': () => trips, 'GET /api/v1/cities': () => [ROME, PARIS] });

  it.each([
    ['America/Los_Angeles', '2027-03-02T07:30:00Z'],
    ['Pacific/Auckland', '2027-02-28T11:01:00Z'],
  ])('a trip that ends today is still upcoming near midnight in %s', async (zone, now) => {
    clock(zone, now);
    const trips = [
      trip('t0', 'Yesterday', '2027-02-20', '2027-02-28'),
      trip('t1', 'Last day', '2027-02-22', '2027-03-01', { targetMinor: 150_000 }),
      trip('t2', 'Later', '2027-05-01', '2027-05-04'),
    ];
    fakeServer(routes(trips), ME);
    show(<Dashboard />);
    const next = await screen.findByRole('region', { name: 'Upcoming trip' });
    expect(next).toHaveTextContent('Last day');
    expect(within(next).getByRole('link', { name: /Open trip/ })).toHaveAttribute('href', '/trips/t1');
    expect(screen.getByText(/Your target is €1,500/)).toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles.slice(0, 3)).toEqual(['Last day', 'Later', 'Yesterday']);
  });

  it('defect 17: never adds up different currencies', async () => {
    const later = [addDays(today, 5), addDays(today, 9)] as const;
    fakeServer(
      routes([
        trip('t1', 'A', ...later, { totalMinor: 100_000 }),
        trip('t2', 'B', ...later, { totalMinor: 50_000 }),
        trip('t3', 'C', ...later, { totalMinor: 9_000, currency: 'JPY' }),
      ]),
      ME,
    );
    show(<Dashboard />);
    const total = (await screen.findAllByText('Estimated total'))[0].parentElement!;
    expect(total).toHaveTextContent('€1,500');
    expect(total).toHaveTextContent('¥9,000');
    // Rome appears in every trip, but is one city.
    expect(screen.getByText('Cities on your routes').parentElement).toHaveTextContent('1');
  });

  it('says beside every total how many activities have no price', async () => {
    const later = [addDays(today, 5), addDays(today, 9)] as const;
    fakeServer(routes([trip('t1', 'A', ...later, { unpricedActivities: 1 }), trip('t2', 'B', ...later, { unpricedActivities: 2 })]), ME);
    show(<Dashboard />);
    const [stats] = await screen.findAllByText('Estimated total');
    expect(stats.parentElement).toHaveTextContent('3 activities have no price');
    expect(screen.getByRole('region', { name: 'Budget of this trip' })).toHaveTextContent('1 activity has no price');
  });

  it('says when trips cannot be loaded, and loads them on request', async () => {
    let broken = true;
    fakeServer({ ...routes([]), 'GET /api/v1/trips': () => (broken ? refused('BAD_INPUT', 400) : [trip('t1', 'Rome', today, today)]) }, ME);
    show(<Dashboard />);
    await screen.findByRole('alert');
    expect(screen.queryByText('No trips yet')).not.toBeInTheDocument();
    broken = false;
    await userEvent.click(button('Try again'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Rome' })).toBeInTheDocument();
  });

  it('invites to a first trip', async () => {
    fakeServer(routes([]), ME);
    show(<Dashboard />);
    await screen.findByText('No trips yet');
    expect(screen.getByText('Your next chapter starts here')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('trip list', () => {
  const past = trip('t0', 'Old trip', addDays(today, -9), addDays(today, -1));
  const now = trip('t1', 'This week', addDays(today, -2), today);
  const later = trip('t2', '<b>Spring</b> روما', addDays(today, 60), addDays(today, 67), {
    targetMinor: 90_000, isPublic: true, memberCount: 3, cities: [ROME, PARIS, ROME, PARIS, ROME, PARIS],
  });
  const list = (trips = [past, now, later]) => ({ 'GET /api/v1/trips': () => trips });
  const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

  it('tells upcoming and past trips apart', async () => {
    fakeServer(list(), ME);
    show(<TripList />);
    await screen.findByText('Old trip');
    expect(titles()).toEqual(['This week', '<b>Spring</b> روما', 'Old trip']);
    await userEvent.click(button('Upcoming'));
    expect(titles()).toEqual(['This week', '<b>Spring</b> روما']);
    expect(button('Upcoming')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button('Past'));
    expect(titles()).toEqual(['Old trip']);
  });

  it('defect 5: shows the total, and compares it only with a target that was set', async () => {
    fakeServer(list([now, later]), ME);
    show(<TripList />);
    const [withoutTarget, withTarget] = await screen.findAllByRole('article');
    expect(withoutTarget).toHaveTextContent('€1,000');
    expect(withoutTarget).not.toHaveTextContent(/target/);
    expect(withTarget).toHaveTextContent('€1,000 of €900');
    expect(withTarget).toHaveTextContent('€100 over your target');
    expect(withTarget).toHaveTextContent('+2 more');
  });

  it('says that activities without a price are not in the total', async () => {
    fakeServer(list([now, { ...later, unpricedActivities: 2 }]), ME);
    show(<TripList />);
    const [without, withSome] = await screen.findAllByRole('article');
    expect(without).not.toHaveTextContent(/no price/);
    expect(withSome).toHaveTextContent('2 activities have no price and are not included.');
  });

  it('searches on the server and keeps the address', async () => {
    const sent = fakeServer({ 'GET /api/v1/trips': ({ path }) => (path.includes('q=') ? [] : [now]) }, ME);
    show(<TripList />);
    await screen.findByText('This week');
    await userEvent.type(screen.getByLabelText('Search'), 'oslo');
    await screen.findByText('No trips match “oslo”');
    expect(sentTo(sent, 'GET /api/v1/trips').map(({ path }) => path)).toEqual(['/api/v1/trips', '/api/v1/trips?q=oslo']);
    expect(window.location.search).toBe('?q=oslo');
  });

  it('deletes only after saying what is lost', async () => {
    let trips = [now, later];
    const sent = fakeServer(
      { 'GET /api/v1/trips': () => trips, 'DELETE /api/v1/trips/t2': () => ((trips = [now]), null) },
      ME,
    );
    show(<TripList />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete <b>Spring</b> روما' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this trip?' });
    expect(dialog).toHaveTextContent('“<b>Spring</b> روما” will be deleted with its cities, activities, notes and expenses');
    expect(dialog).toHaveTextContent('Its shared link will stop working');
    expect(dialog).toHaveTextContent('Others on this trip: 2. It will be gone for them too');
    expect(sentTo(sent, 'DELETE /api/v1/trips/t2')).toHaveLength(0);
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete trip' }));
    await waitFor(() => expect(titles()).toEqual(['This week']));
    expect(sentTo(sent, 'DELETE /api/v1/trips/t2')[0].body).toEqual({ version: 3 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('The trip was deleted.')).toBeInTheDocument();
  });

  it('keeps a trip that changed meanwhile, shows the new one and lets it be deleted then', async () => {
    let version = 3;
    const sent = fakeServer(
      {
        'GET /api/v1/trips': () => [{ ...now, version, title: `Version ${version}` }],
        'DELETE /api/v1/trips/t1': ({ body }) => {
          if ((body as { version: number }).version === 4) return null;
          version = 4;
          return refused('STALE_VERSION', 409, { trip: {} });
        },
      },
      ME,
    );
    show(<TripList />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Version 3' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete trip' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('changed somewhere else');
    expect(dialog).toHaveTextContent('“Version 4”');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete trip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sentTo(sent, 'DELETE /api/v1/trips/t1')).toHaveLength(2);
  });
});

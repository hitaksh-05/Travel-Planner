import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, loadTripsAgain, ME, refused, sentTo, show, type Sent } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import { legsBetween, type LegView } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const TRIP = testTrip([
  ['paris', 'Paris', 3],
  ['rome', 'Rome', 4, [
    testActivity('walk', 'Walk', { startTime: '09:30', durationMin: 90, costMinor: 1250, note: 'Good shoes' }),
    testActivity('gelato', 'Gelato', { position: 1 }),
    testActivity('museum', 'Museum', { position: 2, activityKey: 'museum', costMinor: 2000 }),
    testActivity('later', 'Later', { dayOffset: null }),
  ]],
]);
const BASE = '/api/v1/trips/t1';
const listed = (key: string, name: string, category: string, costInr: number) => ({ key, name, category, costInr, description: '', imageUrl: null, durationMin: 60 });
const CATALOGUE = {
  'GET /api/v1/cities': () => [{ key: 'oslo', name: 'Oslo', countryName: 'Norway' }, { key: 'rome', name: 'Rome', countryName: 'Italy' }],
  'GET /api/v1/cities/rome/activities': () => [listed('museum', 'Museum', 'culture', 1500), listed('food', 'Crème tour', 'food', 4000)],
  'GET /api/v1/cities/paris/activities': () => [],
};

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
  // Not in jsdom; dragging brings its item into view.
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('scrollBy', () => {});
});

async function open(tab: string, routes: Parameters<typeof fakeServer>[0] = {}, trip: TripView = TRIP) {
  window.history.replaceState(null, '', `/trips/t1?tab=${tab}`);
  const sent = fakeServer({ ...CATALOGUE, [`GET ${BASE}`]: () => trip, ...routes }, ME);
  const view = show(<TripPage id="t1" />);
  await screen.findByRole('heading', { level: 1, name: trip.title });
  // The code of some tabs is loaded when they are opened.
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  return { sent, view };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const bodies = (sent: Sent[], route: string) => sentTo(sent, route).map(({ body }) => body);
const names = (list: HTMLElement) => within(list).getAllByRole('listitem').map((item) => within(item).getByRole('heading').textContent);

describe('towns of one name', () => {
  it.each(['overview', 'destinations'])('are told apart in %s', async (tab) => {
    const trip = testTrip([['a', 'Springfield', 2], ['b', 'Springfield', 2]]);
    trip.stops[0].city.admin = 'Illinois';
    trip.stops[1].city.admin = 'Missouri';
    await open(tab, {}, trip);
    expect(screen.getByText('Illinois, Italy')).toBeInTheDocument();
    expect(screen.getByText('Missouri, Italy')).toBeInTheDocument();
  });
});

describe('opening a trip', () => {
  it('defect 15: a link opened directly shows loading, then the trip, and never "not found"', async () => {
    let answer: (trip: TripView) => void = () => {};
    window.history.replaceState(null, '', '/trips/t1');
    fakeServer({ [`GET ${BASE}`]: () => new Promise<TripView>((resolve) => (answer = resolve)) }, ME);
    show(<TripPage id="t1" />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByRole('heading')).toBeNull();
    await act(async () => answer(TRIP));
    expect(await screen.findByRole('heading', { level: 1, name: 'Spring' })).toBeInTheDocument();
  });

  it('shows "not found" only when the server says so, and otherwise offers to try again', async () => {
    fakeServer({}, ME);
    const view = show(<TripPage id="t1" />);
    expect(await screen.findByRole('heading', { level: 1, name: /wandered/ })).toBeInTheDocument();
    view.unmount();
    fakeServer({ [`GET ${BASE}`]: () => refused('FORBIDDEN', 403) }, ME);
    show(<TripPage id="t1" />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('opens one without cities, of 0 nights and in the past', async () => {
    const empty = testTrip([], { startDate: '2020-01-05', endDate: '2020-01-05', unplannedNights: 0 });
    for (const [tab, text] of [['overview', /No cities yet/], ['destinations', /No cities yet/], ['activities', /Add a city first/], ['itinerary', /Add a city first/]] as const) {
      const { view } = await open(tab, {}, empty);
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
      view.unmount();
    }
  });
});

describe('overview', () => {
  it('shows names exactly as typed', async () => {
    const title = '<b>שלום</b> 🍕';
    await open('overview', {}, { ...TRIP, title, note: 'a\n<i>b</i>' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByText(/<i>b<\/i>/)).toBeInTheDocument();
  });

  it('claims nothing about the budget without a target, and says by how much one is passed', async () => {
    const { view } = await open('overview');
    expect(screen.queryByText(/target/i)).toBeNull();
    view.unmount();
    await open('overview', {}, { ...TRIP, targetMinor: 100_000 });
    expect(screen.getByText(/€200 over your target/)).toBeInTheDocument();
  });

  it('sends only the details that were changed', async () => {
    const { sent } = await open('overview', { [`PATCH ${BASE}`]: () => ({ ...TRIP, title: 'Summer', version: 2 }) });
    await userEvent.click(button('Edit details'));
    const title = await screen.findByLabelText('Name of the trip');
    await userEvent.clear(title);
    await userEvent.type(title, 'Summer');
    await userEvent.click(button('Save changes'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Summer' })).toBeInTheDocument();
    expect(bodies(sent, `PATCH ${BASE}`)).toEqual([{ version: 1, title: 'Summer' }]);
    expect(screen.queryByLabelText('Name of the trip')).toBeNull();
  });

  it('says exactly what a shorter trip loses, and declining keeps what was typed', async () => {
    const { sent } = await open('overview', {
      [`PATCH ${BASE}`]: () => refused('CONFIRM_REQUIRED', 409, { kind: 'shorten', stops: [{ id: 's-rome', from: 4, to: 1 }], unscheduled: 2 }),
    });
    await userEvent.click(button('Edit details'));
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-03-05' } });
    await userEvent.click(button('Save changes'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Rome: 1 night instead of 4');
    expect(dialog).toHaveTextContent('2 activities lose their day');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('End date')).toHaveValue('2027-03-05');
    expect(sentTo(sent, `PATCH ${BASE}`)).toHaveLength(1);
  });

  it('puts what the server refuses beside its input', async () => {
    await open('overview', { [`PATCH ${BASE}`]: () => refused('BAD_INPUT', 400, { issues: [{ path: 'endDate', code: 'too_long' }] }) });
    await userEvent.click(button('Edit details'));
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2029-03-05' } });
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText('A trip can last 365 nights at most.')).toBeInTheDocument();
  });
});

describe('cities', () => {
  const ORDER = `PUT ${BASE}/stops/order`;
  const route = () => screen.getByRole('list', { name: 'Your route' });

  it('shows dates, nights and what is left to plan', async () => {
    await open('destinations');
    expect(names(route())).toEqual(['Paris', 'Rome']);
    expect(route()).toHaveTextContent('Thu, Mar 4 – Mon, Mar 8');
    expect(screen.getByText('2 nights still to plan')).toBeInTheDocument();
  });

  it('finds towns once typing pauses, tells those with one name apart, and adds one with the keyboard', async () => {
    const town = (key: string, admin: string) => ({
      key, name: 'Springfield', admin, countryName: 'United States', imageUrl: null, description: '', dailyCostInr: 15_000, costFromCountry: true,
    });
    const STOPS = `POST ${BASE}/stops`;
    const { sent } = await open('destinations', {
      'GET /api/v1/cities': ({ path }: { path: string }) =>
        path.endsWith('q=spri') ? [town('s-2', 'Missouri'), town('s-1', 'Illinois')] : [],
      [STOPS]: () => new Promise(() => {}),
    });
    const searches = () => sentTo(sent, 'GET /api/v1/cities').map(({ path }) => path).filter((path) => path.includes('q='));
    await userEvent.type(screen.getByLabelText('Find a city'), 'spri');
    const choices = await screen.findByRole('list', { name: 'Cities to choose from' });
    expect(searches()).toEqual(['/api/v1/cities?q=spri']);
    expect(choices).toHaveTextContent('Illinois, United States');
    expect(choices).toHaveTextContent('Rough estimate for United States');
    expect(choices.querySelectorAll('.picture-missing')).toHaveLength(2);
    button('Add Springfield, Illinois, United States').focus();
    await userEvent.keyboard('{Enter}');
    expect(bodies(sent, STOPS)[0]).toMatchObject({ cityKey: 's-1' });

    await userEvent.type(screen.getByLabelText('Find a city'), 'zzz');
    expect(await screen.findByText(/^No town found/)).toBeInTheDocument();
  });

  it('defect 7: moves a city with its buttons, and the dates follow at once', async () => {
    const { sent } = await open('destinations', { [ORDER]: () => new Promise(() => {}) });
    expect(button('Move Paris up')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('Move Paris up'));
    expect(sentTo(sent, ORDER)).toHaveLength(0);
    await userEvent.click(button('Move Rome up'));
    expect(names(route())).toEqual(['Rome', 'Paris']);
    expect(route()).toHaveTextContent('Mon, Mar 1 – Fri, Mar 5');
    expect(bodies(sent, ORDER)).toEqual([{ version: 1, stopIds: ['s-rome', 's-paris'] }]);
    expect(screen.getByText('Saving…')).toBeInTheDocument();
  });

  it('moves a city by dragging its handle with the keyboard', async () => {
    // Every row 100 px high, as jsdom lays nothing out.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const row = this.closest('li');
      const top = row ? [...row.parentElement!.children].indexOf(row) * 100 : 0;
      return new DOMRect(0, top, 300, 100);
    });
    const { sent } = await open('destinations', { [ORDER]: () => new Promise(() => {}) });
    const press = async (code: string) => {
      fireEvent.keyDown(document.activeElement!, { code });
      await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    };
    button('Drag Paris').focus();
    await press('Space');
    await press('ArrowDown');
    await press('Space');
    await waitFor(() => expect(names(route())).toEqual(['Rome', 'Paris']));
    expect(bodies(sent, ORDER)).toEqual([{ version: 1, stopIds: ['s-rome', 's-paris'] }]);
  });

  it('asks before a longer stay makes the trip longer, and declining changes nothing', async () => {
    const PATCH = `PATCH ${BASE}/stops/s-rome`;
    const { sent } = await open('destinations', {
      [PATCH]: ({ body }) =>
        (body as { confirm?: true }).confirm ? { ...TRIP, version: 2 } : refused('CONFIRM_REQUIRED', 409, { kind: 'extend', nights: 2 }),
    });
    const nights = screen.getByRole('spinbutton', { name: 'Nights in Rome' });
    await userEvent.clear(nights);
    await userEvent.type(nights, '8{Enter}');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('This makes your trip 2 nights longer. Extend it?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(nights).toHaveValue(4);
    await userEvent.click(button('One more night in Rome'));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Extend the trip' }));
    await waitFor(() => expect(bodies(sent, PATCH).at(-1)).toEqual({ version: 1, nights: 5, confirm: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    [{ kind: 'removeStop', activities: 4 }, 'Remove Rome', 'Remove Rome?Its 4 activities will be removed with it'],
    [{ kind: 'unschedule', count: 1 }, 'One night less in Rome', '1 activity loses its day'],
  ])('says exactly what goes: %o', async (details, press, text) => {
    const ask = () => refused('CONFIRM_REQUIRED', 409, details);
    await open('destinations', { [`DELETE ${BASE}/stops/s-rome`]: ask, [`PATCH ${BASE}/stops/s-rome`]: ask });
    await userEvent.click(button(press));
    expect(await screen.findByRole('dialog')).toHaveTextContent(text);
  });

  it('adds a city for the chosen nights, also one that is on the route already', async () => {
    const POST = `POST ${BASE}/stops`;
    const { sent } = await open('destinations', { [POST]: () => ({ ...TRIP, version: 2 }) });
    fireEvent.change(screen.getByLabelText('Nights there'), { target: { value: '2' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Add Rome' }));
    await waitFor(() => expect(bodies(sent, POST)).toEqual([{ version: 1, cityKey: 'rome', nights: 2 }]));
  });

  it('defect 4: puts a failed change back, says so, and tries again on request', async () => {
    let broken = true;
    await open('destinations', {
      [ORDER]: () => (broken ? refused('INTERNAL', 500) : { ...TRIP, stops: TRIP.stops.toReversed(), version: 2 }),
    });
    await userEvent.click(button('Move Rome up'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Move Rome to place 1');
    expect(names(route())).toEqual(['Paris', 'Rome']);
    broken = false;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(names(route())).toEqual(['Rome', 'Paris']));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('travel between cities', () => {
  const PUT = `PUT ${BASE}/legs`;
  const placed = (trip: TripView, ...places: [number, number][]): TripView => {
    const stops = trip.stops.map((stop, i) => ({ ...stop, city: { ...stop.city, lat: places[i][0], lng: places[i][1] } }));
    return { ...trip, stops, legs: legsBetween(stops, []) };
  };
  const ROUTE = placed(TRIP, [48.86, 2.35], [41.9, 12.5]);
  const withLeg = (changes: Partial<LegView>): TripView => ({ ...ROUTE, legs: [{ ...ROUTE.legs[0], ...changes }] });
  const PAIR = { fromStopId: 's-paris', toStopId: 's-rome' };
  const leg = () => screen.getByRole('group', { name: 'From Paris to Rome' });
  const DEPART = { date: '2027-03-04', time: '10:00' };
  const ARRIVE = { date: '2027-03-04', time: '12:05' };

  it('shows distance, a suggestion and a rough estimate, and says what it cannot tell', async () => {
    await open('destinations', {}, ROUTE);
    expect(leg()).toHaveTextContent(/1,10\d km in a straight line/);
    expect(within(leg()).getByLabelText('Travel by')).toHaveValue('flight');
    expect(leg()).toHaveTextContent('about 4 hr 30 min (rough estimate)');
    expect(screen.getByText(/cannot tell whether a road, a line or a flight exists/)).toBeInTheDocument();
    // Nothing is known of the cost, so nothing is said that looks like 0.
    expect(leg()).not.toHaveTextContent('€');
    expect(screen.getAllByRole('group', { name: /^From / })).toHaveLength(1);
  });

  it('shows none between two stays in the same city', async () => {
    await open('destinations', {}, testTrip([['rome', 'Rome', 2], ['rome', 'Rome', 1]].map(([key, name, nights]) => [key, name, nights] as [string, string, number])));
    expect(screen.queryByRole('group', { name: /^From / })).toBeNull();
    expect(screen.queryByText(/cannot tell whether/)).toBeNull();
  });

  it('changes the way of travelling at once, and has no estimate for a bus', async () => {
    const { sent } = await open('destinations', { [PUT]: () => new Promise(() => {}) }, ROUTE);
    await userEvent.selectOptions(within(leg()).getByLabelText('Travel by'), 'bus');
    expect(leg()).toHaveTextContent('no time estimate');
    expect(leg()).not.toHaveTextContent('rough estimate');
    expect(bodies(sent, PUT)).toEqual([{ version: 1, ...PAIR, mode: 'bus' }]);
  });

  it('sends the times and cost that were entered, and then shows them in place of the estimate', async () => {
    const after = { ...withLeg({ depart: DEPART, arrive: ARRIVE, minutes: 125, costMinor: 8_050 }), version: 2 };
    const { sent } = await open('destinations', { [PUT]: () => after }, ROUTE);
    await userEvent.click(button('Add times and cost: Paris to Rome'));
    fireEvent.change(screen.getByLabelText('Departure time'), { target: { value: '10:00' } });
    // The day is the one of the route, until another is chosen.
    expect(screen.getByLabelText('Departure date')).toHaveValue('2027-03-04');
    fireEvent.change(screen.getByLabelText('Arrival time'), { target: { value: '12:05' } });
    await userEvent.type(screen.getByLabelText('Cost (optional)'), '80.50');
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(leg()).toHaveTextContent('2 hr 5 min · Thu, Mar 4, 10:00 to Thu, Mar 4, 12:05'));
    expect(bodies(sent, PUT)).toEqual([{ version: 1, ...PAIR, depart: DEPART, arrive: ARRIVE, costMinor: 8_050 }]);
    expect(leg()).toHaveTextContent('€80.50');
    expect(leg()).not.toHaveTextContent('estimate');
    expect(screen.queryByLabelText('Departure time')).toBeNull();
  });

  it('asks for a date with a time, and sends only what changed', async () => {
    const { sent } = await open('destinations', { [PUT]: () => ({ ...ROUTE, version: 2 }) }, withLeg({ depart: DEPART, arrive: ARRIVE, costMinor: 8_050 }));
    await userEvent.click(button('Edit times and cost: Paris to Rome'));
    fireEvent.change(screen.getByLabelText('Arrival time'), { target: { value: '' } });
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText('Enter both the date and the time, or neither.')).toBeInTheDocument();
    expect(sentTo(sent, PUT)).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Arrival date'), { target: { value: '' } });
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(bodies(sent, PUT)).toEqual([{ version: 1, ...PAIR, arrive: null }]));
  });

  it('shows what the server refuses beside its input', async () => {
    await open('destinations', { [PUT]: () => refused('BAD_INPUT', 400, { issues: [{ path: 'arrive.date', code: 'before_departure' }] }) }, ROUTE);
    await userEvent.click(button('Add times and cost: Paris to Rome'));
    fireEvent.change(screen.getByLabelText('Arrival time'), { target: { value: '01:00' } });
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText(/The arrival is not after the departure/)).toBeInTheDocument();
    expect(screen.getByLabelText('Arrival date')).toHaveAttribute('aria-invalid', 'true');
  });

  it('review focus 3: says how many lose their times when cities are separated', async () => {
    const REORDER = `PUT ${BASE}/stops/order`;
    const { sent } = await open('destinations', {
      [REORDER]: ({ body }) => (body as { confirm?: true }).confirm ? { ...ROUTE, version: 2 } : refused('CONFIRM_REQUIRED', 409, { kind: 'dropLegs', count: 2 }),
      [`DELETE ${BASE}/stops/s-rome`]: () => refused('CONFIRM_REQUIRED', 409, { kind: 'removeStop', activities: 4, legs: 1 }),
    }, withLeg({ costMinor: 8_050 }));
    await userEvent.click(button('Move Rome up'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Move Rome to place 1?');
    expect(dialog).toHaveTextContent('for 2 journeys between cities will be removed');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Go ahead' }));
    await waitFor(() => expect(bodies(sent, REORDER).at(-1)).toEqual({ version: 1, stopIds: ['s-rome', 's-paris'], confirm: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(button('Remove Rome'));
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Its 4 activities will be removed.*for 1 journey between/);
  });

  describe('with a form open', () => {
    const REORDER = `PUT ${BASE}/stops/order`;
    const cost = () => screen.queryByLabelText('Cost (optional)');
    const reversed = (trip: TripView): TripView => {
      const stops = trip.stops.toReversed();
      return { ...trip, stops, legs: legsBetween(stops, []), version: trip.version + 1 };
    };
    const typeCost = async (name = 'Add times and cost: Paris to Rome') => {
      await userEvent.click(button(name));
      await userEvent.type(screen.getByLabelText('Cost (optional)'), '50');
    };

    it('has what was typed again when the cities stay as they were after all', async () => {
      await open('destinations', { [REORDER]: () => refused('CONFIRM_REQUIRED', 409, { kind: 'dropLegs', count: 1 }) }, withLeg({ depart: DEPART }));
      await userEvent.click(button('Edit times and cost: Paris to Rome'));
      await userEvent.type(screen.getByLabelText('Cost (optional)'), '50');
      await userEvent.click(button('Move Rome up'));
      const dialog = await screen.findByRole('dialog');
      expect(cost()).toBeNull();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(cost()).toHaveValue('50'));
      expect(screen.queryByText(/You were logged out/)).toBeNull();
    });

    it('has it again when the cities are moved back, and sends also what was dropped meanwhile', async () => {
      let trip = withLeg({ depart: DEPART });
      const { sent } = await open('destinations', {
        [REORDER]: () => (trip = reversed(trip)),
        [PUT]: () => ({ ...trip, version: trip.version + 1 }),
      }, trip);
      await userEvent.click(button('Edit times and cost: Paris to Rome'));
      await userEvent.type(screen.getByLabelText('Cost (optional)'), '50');
      await userEvent.click(button('Move Rome up'));
      await screen.findByText('Saved');
      expect(cost()).toBeNull();
      await userEvent.click(button('Move Paris up'));
      await waitFor(() => expect(cost()).toHaveValue('50'));
      await userEvent.click(button('Save changes'));
      await waitFor(() => expect(cost()).toBeNull());
      expect(bodies(sent, PUT)).toEqual([{ version: 3, ...PAIR, depart: DEPART, costMinor: 5_000 }]);
    });

    it('forgets it when the form is cancelled', async () => {
      const { view } = await open('destinations', {}, ROUTE);
      await typeCost();
      await userEvent.click(button('Cancel'));
      expect(cost()).toBeNull();
      view.unmount();
      await open('destinations', {}, ROUTE);
      expect(cost()).toBeNull();
    });

    it('keeps nothing of it after a logout', async () => {
      await open('destinations', {}, ROUTE);
      await typeCost();
      const otherTab = new BroadcastChannel('session');
      otherTab.postMessage('logged-out');
      await waitFor(() => expect(cost()).toBeNull());
      otherTab.close();
      expect(Object.keys(sessionStorage)).toEqual([]);
    });

    it('says what could not be saved when another tab has separated the cities', async () => {
      const newer = reversed(ROUTE);
      await open('destinations', {
        [PUT]: ({ body }) => (body as { version: number }).version === 1
          ? refused('STALE_VERSION', 409, { trip: newer })
          : refused('BAD_INPUT', 400, { issues: [{ path: 'toStopId', code: 'not_next' }] }),
      }, ROUTE);
      await typeCost();
      await userEvent.click(button('Save changes'));
      await userEvent.click(await screen.findByRole('button', { name: 'Apply my change' }));
      const alert = await screen.findByText('These two cities no longer follow each other.');
      expect(alert.closest('[role=alert]')).toHaveTextContent('Times and cost of travel from Paris to Rome · €50');
    });
  });

  it('is also in both lists of days', async () => {
    const trip = withLeg({ mode: 'train', estimatedMinutes: 900 });
    for (const tab of ['itinerary', 'itinerary&view=list']) {
      const { view } = await open(tab, {}, trip);
      expect(screen.getAllByText(/Train, about 15 hr \(rough estimate\)/).length).toBeGreaterThan(0);
      view.unmount();
    }
  });
});

describe('days', () => {
  const day = (name: RegExp) => screen.getByRole('list', { name });
  const FIRST = /Rome.*Thu, Mar 4/;

  it('shows every day of each city, also empty ones, and those without a day', async () => {
    await open('itinerary');
    expect(names(day(FIRST))).toEqual(['Walk', 'Gelato', 'Museum']);
    expect(day(FIRST)).toHaveTextContent('09:30');
    expect(day(FIRST)).toHaveTextContent('1 hr 30 min');
    expect(day(FIRST)).toHaveTextContent('€12.50 per person');
    expect(names(day(/Rome.*Not scheduled/))).toEqual(['Later']);
    // March 4 is a travel day, so it is in both cities.
    expect(screen.getAllByRole('heading', { name: /Thu, Mar 4/ })).toHaveLength(2);
    expect(screen.getByText('2 nights still to plan')).toBeInTheDocument();
  });

  it('moves an activity with its menu, keeping its time', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const { sent } = await open('itinerary', { [PATCH]: () => new Promise(() => {}) });
    await userEvent.selectOptions(screen.getByLabelText('Move “Walk” to'), 'Not scheduled');
    expect(names(day(/Rome.*Not scheduled/))).toContain('Walk');
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, dayOffset: null }]);
  });

  it('orders those without a time with buttons', async () => {
    const PUT = `PUT ${BASE}/stops/s-rome/activity-order`;
    const { sent } = await open('itinerary', { [PUT]: () => new Promise(() => {}) });
    expect(screen.queryByRole('button', { name: 'Move Walk up' })).toBeNull();
    await userEvent.click(button('Move Museum up'));
    expect(names(day(FIRST))).toEqual(['Walk', 'Museum', 'Gelato']);
    expect(bodies(sent, PUT)).toEqual([{ version: 1, dayOffset: 0, activityIds: ['museum', 'gelato'] }]);
  });

  it('edits in place and sends only what changed', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const { sent } = await open('itinerary', { [PATCH]: () => ({ ...TRIP, version: 2 }) });
    await userEvent.click(button('Edit Walk'));
    expect(screen.getByLabelText('Cost')).toHaveValue('12.50');
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Cost'), { target: { value: 'lots' } });
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText(/Enter an amount/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cost'), { target: { value: '20' } });
    await userEvent.selectOptions(screen.getByLabelText('The cost is'), 'for the group');
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(screen.queryByLabelText('Cost')).toBeNull());
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, startTime: null, costMinor: 2000, costBasis: 'group' }]);
  });

  it('tells an unknown price from a free one, and can change one into the other', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const free = testTrip([['rome', 'Rome', 2, [testActivity('walk', 'Walk', { costMinor: 0 }), testActivity('park', 'Park', { costMinor: null, position: 1 })]]]);
    const { sent } = await open('itinerary', { [PATCH]: () => ({ ...free, version: 2 }) }, free);
    expect(screen.getByText(/· free$/)).toBeInTheDocument();
    expect(screen.getByText(/· price unknown$/)).toBeInTheDocument();
    await userEvent.click(button('Edit Park'));
    expect(screen.getByLabelText('Cost')).toHaveValue('');
    await userEvent.click(button('Cancel'));
    await userEvent.click(button('Edit Walk'));
    expect(screen.getByLabelText('Cost')).toHaveValue('0');
    await userEvent.clear(screen.getByLabelText('Cost'));
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(bodies(sent, PATCH)).toEqual([{ version: 1, costMinor: null }]));
  });

  it('keeps the name and type of listed activities fixed', async () => {
    await open('itinerary');
    await userEvent.click(button('Edit Museum'));
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(screen.getByLabelText('Cost')).toBeInTheDocument();
  });

  it('asks before removing one', async () => {
    const DELETE = `DELETE ${BASE}/activities/walk`;
    const { sent } = await open('itinerary', { [DELETE]: () => ({ ...TRIP, version: 2 }) });
    await userEvent.click(button('Remove Walk'));
    const dialog = await screen.findByRole('dialog');
    expect(sentTo(sent, DELETE)).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(bodies(sent, DELETE)).toEqual([{ version: 1 }]));
  });

  it('keeps a half-typed form when the login ends, and opens it again on the same page', async () => {
    const { view } = await open('itinerary', { [`PATCH ${BASE}/activities/walk`]: () => refused('LOGIN_REQUIRED', 401) });
    await userEvent.click(button('Edit Walk'));
    await userEvent.type(screen.getByLabelText('Note'), ' and water');
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Ftrips%2Ft1%3Ftab%3Ditinerary'));
    view.unmount();
    await open('itinerary');
    expect(screen.getByLabelText('Note')).toHaveValue('Good shoes and water');
    expect(screen.getByText(/You were logged out/)).toBeInTheDocument();
  });

  it('also keeps text that was not sent yet, when another change finds the login ended', async () => {
    const { view } = await open('itinerary', { [`PATCH ${BASE}/activities/gelato`]: () => refused('LOGIN_REQUIRED', 401) });
    await userEvent.click(button('Edit Walk'));
    await userEvent.type(screen.getByLabelText('Note'), ' and water');
    await userEvent.selectOptions(screen.getByLabelText('Move “Gelato” to'), 'Not scheduled');
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    view.unmount();
    await open('itinerary');
    expect(screen.getByLabelText('Note')).toHaveValue('Good shoes and water');
    expect(await screen.findByRole('alert')).toHaveTextContent('Take “Gelato” off its day');
  });

  it('keeps typed text through a change made elsewhere, until it is applied', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const newer = { ...TRIP, title: 'From elsewhere', version: 5 };
    const { sent } = await open('itinerary', {
      [PATCH]: ({ body }) => ((body as { version: number }).version === 5 ? { ...newer, version: 6 } : refused('STALE_VERSION', 409, { trip: newer })),
    });
    await userEvent.click(button('Edit Walk'));
    await userEvent.type(screen.getByLabelText('Note'), '!');
    await userEvent.click(button('Save changes'));
    expect(await screen.findByRole('heading', { level: 1, name: 'From elsewhere' })).toBeInTheDocument();
    expect(screen.getByLabelText('Note')).toHaveValue('Good shoes!');
    expect(screen.getByRole('alert')).toHaveTextContent('changed somewhere else');
    expect(screen.getByRole('alert')).toHaveTextContent('Good shoes!');
    await userEvent.click(button('Apply my change'));
    await waitFor(() => expect(screen.queryByLabelText('Note')).toBeNull());
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, note: 'Good shoes!' }, { version: 5, note: 'Good shoes!' }]);
  });
});

describe('activity picker', () => {
  const POST = `POST ${BASE}/stops/s-rome/activities`;
  const inRome = async (routes = {}) => {
    const opened = await open('activities&stop=s-rome&day=2', routes);
    await screen.findByRole('button', { name: 'Add Museum' });
    return opened;
  };

  it('adds a listed activity to the day being viewed, without inventing a time', async () => {
    const { sent } = await inRome({ [POST]: () => ({ ...TRIP, version: 2 }) });
    expect(screen.getByLabelText('Day')).toHaveDisplayValue(/Sat, Mar 6/);
    await userEvent.click(button('Add Museum'));
    await waitFor(() => expect(bodies(sent, POST)).toEqual([{ version: 1, activityKey: 'museum', dayOffset: 2 }]));
    expect(await screen.findByText(/“Museum” was added/)).toBeInTheDocument();
  });

  it('searches without regard to accents, and filters by type and cost', async () => {
    await inRome();
    await userEvent.type(screen.getByLabelText('Search'), 'creme');
    expect(screen.queryByRole('button', { name: 'Add Museum' })).toBeNull();
    expect(button('Add Crème tour')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Search'));
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'Culture');
    expect(screen.queryByRole('button', { name: 'Add Crème tour' })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'All');
    fireEvent.change(screen.getByLabelText(/Maximum cost/), { target: { value: '1000' } });
    expect(await screen.findByText(/No activity matches/)).toBeInTheDocument();
  });

  const place = (n: number, more: object = {}) => ({
    ...listed(`place-${n}`, `Place ${String(n).padStart(2, '0')}`, 'sightseeing', 0), costInr: null, source: 'geoapify', openingHours: null, imageCredit: null, lat: 1, lng: 1, ...more,
  });
  const PLACES = 'POST /api/v1/cities/rome/places';
  const withPlaces = (status: string, activities: object[]) => ({ [PLACES]: () => ({ status, city: TRIP.stops[1].city, activities }) });

  it('shows what is saved at once, and then the places that were looked up', async () => {
    let answer: (found: unknown) => void = () => {};
    const { sent } = await inRome({ [PLACES]: () => new Promise((done) => (answer = done)), [POST]: () => ({ ...TRIP, version: 2 }) });
    expect(screen.getByText('Looking for places to visit…')).toBeInTheDocument();
    expect(screen.queryByText(/Powered by/)).toBeNull();
    const imageUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Old_Tower.jpg/960px-Old_Tower.jpg';
    act(() => answer({
      status: 'ready', city: TRIP.stops[1].city,
      activities: [listed('museum', 'Museum', 'culture', 1500), place(1, { openingHours: 'Mo-Fr 09:00-17:00', imageUrl, imageCredit: 'Ana, CC BY 4.0' })],
    }));
    const card = (await screen.findByRole('heading', { name: 'Place 01' })).closest('li')!;
    expect(card).toHaveTextContent('price unknown');
    expect(card).toHaveTextContent('Opening hours: Mo-Fr 09:00-17:00');
    expect(within(card).getByRole('link', { name: 'Photo: Ana, CC BY 4.0' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Old_Tower.jpg');
    expect(screen.queryByText(/Looking for places/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Powered by Geoapify' })).toHaveAttribute('href', 'https://www.geoapify.com/');
    expect(screen.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeInTheDocument();
    await userEvent.click(button('Add Place 01'));
    await waitFor(() => expect(bodies(sent, POST)).toEqual([{ version: 1, activityKey: 'place-1', dayOffset: 2 }]));
  });

  it.each([['limit', /try again tomorrow/], ['unavailable', /cannot be looked up right now/], ['unconfirmed', /Confirm your email address to look for places/]])('says so when the answer is %s, and keeps the rest', async (status, text) => {
    await inRome(withPlaces(status, [listed('museum', 'Museum', 'culture', 1500)]));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(button('Add Museum')).toBeInTheDocument();
    expect(button('Add your own')).toBeInTheDocument();
  });

  it('says so when the server fails, and says nothing about an old list', async () => {
    const { view } = await inRome({ [PLACES]: () => refused('INTERNAL', 500) });
    expect(await screen.findByText(/cannot be looked up right now/)).toBeInTheDocument();
    view.unmount();
    await inRome(withPlaces('stale', [listed('museum', 'Museum', 'culture', 1500), place(1)]));
    expect(await screen.findByRole('button', { name: 'Add Place 01' })).toBeInTheDocument();
    expect(screen.queryByText(/looked up|Looking/)).toBeNull();
  });

  it('shows a long list in part first, and leaves unknown prices out below a maximum cost', async () => {
    await inRome(withPlaces('ready', [listed('museum', 'Museum', 'culture', 1500), ...Array.from({ length: 60 }, (_, i) => place(i))]));
    await screen.findByRole('button', { name: 'Add Place 05' });
    expect(screen.queryByRole('button', { name: 'Add Place 50' })).toBeNull();
    await userEvent.click(button('Show all 61'));
    expect(button('Add Place 50')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Maximum cost/), { target: { value: '2000' } });
    expect(screen.queryByRole('button', { name: 'Add Place 05' })).toBeNull();
    expect(button('Add Museum')).toBeInTheDocument();
  });

  it('leads with "Add your own" in a city without listed activities', async () => {
    await open('activities&stop=s-paris');
    expect(await screen.findByText(/No activities are listed for Paris yet/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add your own' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search')).toBeNull();
  });

  it('adds one of their own with only a name', async () => {
    const { sent } = await inRome({ [POST]: () => ({ ...TRIP, version: 2 }) });
    await userEvent.click(button('Add your own'));
    await userEvent.type(screen.getByLabelText('Name'), 'Picnic 🧺');
    await userEvent.click(button('Add activity'));
    await waitFor(() => expect(sentTo(sent, POST)).toHaveLength(1));
    expect(bodies(sent, POST)[0]).toEqual({
      version: 1, name: 'Picnic 🧺', category: 'other', dayOffset: 2, startTime: null, durationMin: null, costMinor: null, costBasis: 'person', note: '',
    });
    await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  });
});

describe('a form that is open while the trip changes elsewhere', () => {
  /** A trip that another tab can change. Like the real server, it refuses what is based on an older version. */
  function shared(first: TripView = TRIP) {
    let trip = first;
    const change = ({ body }: Sent) => {
      if ((body as { version: number }).version !== trip.version) return refused('STALE_VERSION', 409, { trip });
      return (trip = { ...trip, version: trip.version + 1 });
    };
    return {
      change,
      get: { [`GET ${BASE}`]: () => trip },
      elsewhere: (changes: Partial<TripView>) => {
        trip = { ...trip, ...changes, version: trip.version + 1 };
        return loadTripsAgain();
      },
    };
  }
  const inYen = () => {
    const [paris, rome] = TRIP.stops;
    const activities = rome.activities.map((each) => (each.id === 'walk' ? { ...each, costMinor: 2_100 } : each));
    return { currency: 'JPY', stops: [paris, { ...rome, activities }] };
  };

  it('never stores a target that was typed in euros as one in yen', async () => {
    const PATCH = `PATCH ${BASE}`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('overview', { ...get, [PATCH]: change });
    await userEvent.click(button('Edit details'));
    await userEvent.type(screen.getByLabelText(/^Target budget/), '50');
    await elsewhere(inYen());
    // The person goes on typing without looking up.
    await userEvent.type(screen.getByLabelText(/^Target budget/), '0');
    expect(screen.getByLabelText(/^Target budget/)).toHaveAccessibleDescription(/In EUR/);
    expect(screen.getByText(/The trip is now in JPY.*still in EUR/)).toBeInTheDocument();
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(bodies(sent, PATCH)).toEqual([]);

    expect(screen.getByLabelText(/^Target budget/)).toHaveAccessibleDescription(/In JPY/);
    await userEvent.type(screen.getByLabelText(/^Target budget/), '80000');
    await userEvent.click(button('Save changes'));
    await userEvent.click(await screen.findByRole('button', { name: 'Apply my change' }));
    await waitFor(() => expect(screen.queryByLabelText(/^Target budget/)).toBeNull());
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, targetMinor: 80_000 }, { version: 2, targetMinor: 80_000 }]);
  });

  it('keeps the currency and the version that a journey was opened with', async () => {
    const PUT = `PUT ${BASE}/legs`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('destinations', { ...get, [PUT]: change });
    await userEvent.click(button('Add times and cost: Paris to Rome'));
    await userEvent.type(screen.getByLabelText('Cost (optional)'), '50');
    await elsewhere(inYen());
    expect(screen.getByLabelText('Cost (optional)')).toHaveAccessibleDescription(/In EUR/);
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(bodies(sent, PUT)).toEqual([]);
    await userEvent.type(screen.getByLabelText('Cost (optional)'), '8000');
    await userEvent.click(button('Save changes'));
    await userEvent.click(await screen.findByRole('button', { name: 'Apply my change' }));
    await waitFor(() => expect(screen.queryByLabelText('Cost (optional)')).toBeNull());
    const body = { fromStopId: 's-paris', toStopId: 's-rome', costMinor: 8_000 };
    expect(bodies(sent, PUT)).toEqual([{ version: 1, ...body }, { version: 2, ...body }]);
  });

  it('refuses the amount also when only the answer tells of the new currency', async () => {
    const PATCH = `PATCH ${BASE}`;
    let trip: TripView = TRIP;
    const { sent } = await open('overview', { [`GET ${BASE}`]: () => trip, [PATCH]: () => refused('STALE_VERSION', 409, { trip }) });
    await userEvent.click(button('Edit details'));
    await userEvent.type(screen.getByLabelText(/^Target budget/), '500');
    trip = { ...TRIP, ...inYen(), version: 2 };
    await userEvent.click(button('Save changes'));
    expect(await screen.findByRole('alert')).toHaveTextContent('€500');
    await userEvent.click(button('Apply my change'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(sentTo(sent, PATCH)).toHaveLength(1);
  });

  it('saves the note of an activity whose cost was in the old currency, and leaves the cost alone', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('itinerary', { ...get, [PATCH]: change });
    await userEvent.click(button('Edit Walk'));
    expect(screen.getByLabelText('Cost')).toHaveValue('12.50');
    await elsewhere(inYen());
    await userEvent.type(screen.getByLabelText('Note'), '!');
    expect(screen.getByLabelText('Cost')).toHaveAccessibleDescription(/^In EUR/);
    await userEvent.click(button('Save changes'));
    await userEvent.click(await screen.findByRole('button', { name: 'Apply my change' }));
    await waitFor(() => expect(screen.queryByLabelText('Note')).toBeNull());
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, note: 'Good shoes!' }, { version: 2, note: 'Good shoes!' }]);
  });

  it('shows what an activity costs now when a cost in the old currency was refused', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('itinerary', { ...get, [PATCH]: change });
    await userEvent.click(button('Edit Walk'));
    fireEvent.change(screen.getByLabelText('Cost'), { target: { value: '13' } });
    await elsewhere(inYen());
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(screen.getByLabelText('Cost')).toHaveValue('2100');
    expect(screen.getByLabelText('Cost')).toHaveAccessibleDescription(/^In JPY/);
    expect(bodies(sent, PATCH)).toEqual([]);
  });

  it('never adds an activity of their own with the cost in the wrong currency', async () => {
    const POST = `POST ${BASE}/stops/s-rome/activities`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('activities&stop=s-rome&day=2', { ...get, [POST]: change });
    await userEvent.click(button('Add your own'));
    await userEvent.type(screen.getByLabelText('Name'), 'Picnic');
    await userEvent.type(screen.getByLabelText('Cost'), '50');
    await elsewhere(inYen());
    await userEvent.click(button('Add activity'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(bodies(sent, POST)).toEqual([]);
  });

  it('asks before it saves over nights that were changed elsewhere while others were typed', async () => {
    const PATCH = `PATCH ${BASE}/stops/s-rome`;
    const { get, change, elsewhere } = shared();
    const { sent } = await open('destinations', { ...get, [PATCH]: change });
    const nights = screen.getByRole('spinbutton', { name: 'Nights in Rome' });
    fireEvent.change(nights, { target: { value: '6' } });
    await elsewhere({ stops: TRIP.stops.map((stop) => (stop.id === 's-rome' ? { ...stop, nights: 5 } : stop)) });
    fireEvent.blur(nights);
    expect(await screen.findByText('This trip was changed somewhere else')).toBeInTheDocument();
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, nights: 6 }]);
  });

  it('still asks after the login ended and the form was opened again', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    const { view } = await open('itinerary', { [PATCH]: () => refused('LOGIN_REQUIRED', 401) });
    await userEvent.click(button('Edit Walk'));
    await userEvent.type(screen.getByLabelText('Note'), '!');
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    view.unmount();
    const newer = { ...TRIP, title: 'From elsewhere', version: 5 };
    const { sent } = await open('itinerary', { [PATCH]: () => refused('STALE_VERSION', 409, { trip: newer }) }, newer);
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText('This trip was changed somewhere else')).toBeInTheDocument();
    expect(bodies(sent, PATCH)).toEqual([{ version: 1, note: 'Good shoes!' }]);
  });

  it('counts own changes from before the login ended', async () => {
    const PATCH = `PATCH ${BASE}/activities/walk`;
    let ended = false;
    const { get, change } = shared();
    const answer = (sent: Sent) => (ended ? refused('LOGIN_REQUIRED', 401) : change(sent));
    const { view } = await open('itinerary', { ...get, [PATCH]: answer, [`PATCH ${BASE}/activities/gelato`]: answer });
    await userEvent.click(button('Edit Walk'));
    await userEvent.type(screen.getByLabelText('Note'), '!');
    await userEvent.selectOptions(screen.getByLabelText('Move “Gelato” to'), 'Not scheduled');
    await screen.findByText('Saved');
    ended = true;
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    view.unmount();
    ended = false;
    const { sent } = await open('itinerary', { ...get, [PATCH]: answer });
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(screen.queryByLabelText('Note')).toBeNull());
    expect(bodies(sent, PATCH)).toEqual([{ version: 2, note: 'Good shoes!' }]);
  });
});

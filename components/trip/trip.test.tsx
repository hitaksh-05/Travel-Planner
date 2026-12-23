import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, ME, refused, sentTo, show, type Sent } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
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
    const title = screen.getByLabelText('Name of the trip');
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
      version: 1, name: 'Picnic 🧺', category: 'other', dayOffset: 2, startTime: null, durationMin: null, costMinor: 0, costBasis: 'person', note: '',
    });
    await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  });
});

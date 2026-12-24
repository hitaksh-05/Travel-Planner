import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, loadTripsAgain, ME, refused, sentTo, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import type { ExpenseView, TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

// jsdom gives everything a size of 0, so there is nothing to draw.
vi.mock('./BudgetChart', () => ({ BudgetChart: () => null }));

const BASE = '/api/v1/trips/t1';
const amounts = (totalMinor: number, estimateMinor = 0) => ({ totalMinor, estimateMinor });
const BUDGET: TripView['budget'] = {
  totalMinor: 120_000,
  averageDailyMinor: 12_000,
  remainingMinor: null,
  unscheduledMinor: 1_500,
  unpricedActivities: 0,
  categories: {
    transport: amounts(0),
    accommodation: amounts(70_000, 70_000),
    activities: amounts(20_000),
    food: amounts(30_000, 25_000),
    misc: amounts(0),
  },
  days: [{ date: '2027-03-01', totalMinor: 100_000 }, { date: '2027-03-02', totalMinor: 18_500 }],
};
const expense = (id: string, more: Partial<ExpenseView> = {}): ExpenseView => ({
  id, title: 'Tapas', category: 'food', amountMinor: 5_000, date: null, ...more,
});
const TRIP = testTrip([['rome', 'Rome', 4, [
  testActivity('opera', 'Opera', { costMinor: 9_000 }),
  testActivity('walk', 'Walk'),
  testActivity('boat', 'Boat', { costMinor: 2_000, costBasis: 'group' }),
]]], { budget: BUDGET, expenses: [expense('e1')] });

beforeEach(() => void vi.spyOn(navigate, 'goTo').mockImplementation(() => {}));

async function open(routes: Parameters<typeof fakeServer>[0] = {}, trip: TripView = TRIP) {
  window.history.replaceState(null, '', '/trips/t1?tab=budget');
  const sent = fakeServer({ [`GET ${BASE}`]: () => trip, ...routes }, ME);
  const view = show(<TripPage id="t1" />);
  await screen.findByRole('heading', { name: 'Where it goes' });
  return { sent, view };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const region = (name: string) => screen.getByRole('region', { name });
async function fill(title: string, amount: string, category: string) {
  await userEvent.click(button('Add an expense'));
  await userEvent.type(screen.getByLabelText('What is it for?'), title);
  await userEvent.type(screen.getByLabelText('Amount'), amount);
  await userEvent.selectOptions(screen.getByLabelText('Category'), category);
}
const ADD = `POST ${BASE}/expenses`;
const HOTEL = expense('e2', { title: 'Hotel', category: 'accommodation', amountMinor: 45_050 });

describe('the numbers', () => {
  it('labels estimates as rough estimates, apart from what was entered', async () => {
    await open();
    const rows = within(region('Where it goes')).getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toHaveLength(5);
    expect(rows.find((row) => row!.startsWith('Accommodation'))).toMatch(/Rough estimate.*€700/);
    expect(rows.find((row) => row!.startsWith('Food'))).toMatch(/€250 of it is a rough estimate.*€300/);
    expect(rows.find((row) => row!.startsWith('Activities'))).not.toMatch(/estimate/);
  });

  it('gives the five categories different colours and a text each', async () => {
    await open();
    const rows = within(region('Where it goes')).getAllByRole('listitem');
    const colours = rows.map((row) => row.querySelector<HTMLElement>('[data-swatch]')!.style.background);
    expect(new Set(colours).size).toBe(5);
    for (const [i, name] of ['Accommodation', 'Transport', 'Food', 'Activities', 'Miscellaneous'].entries()) {
      expect(rows[i]).toHaveTextContent(name);
    }
  });

  it('says that travel costs are missing only while they are', async () => {
    const { view } = await open();
    expect(screen.getByText(/Travel costs aren’t included until you add them/)).toBeInTheDocument();
    view.unmount();
    await open({}, { ...TRIP, expenses: [expense('t', { category: 'transport' })] });
    expect(screen.queryByText(/Travel costs/)).toBeNull();
  });

  it('counts what is known of travel between cities, and says what is not', async () => {
    const route = testTrip([['rome', 'Rome', 2], ['pisa', 'Pisa', 2], ['bari', 'Bari', 2]], { budget: BUDGET });
    const [first, second] = route.legs;
    const ticket = [expense('t', { category: 'transport' })];
    for (const expenses of [[], ticket]) {
      const { view } = await open({}, { ...route, expenses, legs: [{ ...first, costMinor: 4_000 }, second] });
      expect(screen.getByText(/The cost of 1 journey between cities is unknown/)).toBeInTheDocument();
      view.unmount();
    }
    const none = await open({}, { ...route, expenses: ticket });
    expect(screen.getByText(/The costs of 2 journeys between cities are unknown/)).toBeInTheDocument();
    none.view.unmount();
    const { view } = await open({}, { ...route, legs: [{ ...first, costMinor: 4_000 }, second] });
    expect(screen.getByRole('link', { name: /From Rome to Pisa.*€40/ })).toHaveAttribute('href', '/trips/t1?tab=destinations#leg-s-rome');
    view.unmount();
    await open({}, { ...route, legs: route.legs.map((leg) => ({ ...leg, costMinor: 4_000 })) });
    expect(screen.queryByText(/Travel costs|unknown/)).toBeNull();
  });

  it('says how many activities have no price', async () => {
    const { view } = await open();
    expect(screen.queryByText(/no price/)).toBeNull();
    view.unmount();
    await open({}, { ...TRIP, budget: { ...BUDGET, unpricedActivities: 2 } });
    expect(screen.getByText('2 activities have no price and are not included.')).toBeInTheDocument();
  });

  it('claims nothing about a target that is not there', async () => {
    const { view } = await open();
    expect(document.body).not.toHaveTextContent(/on track|over your target|left of your target/i);
    view.unmount();
    const under = await open({}, { ...TRIP, targetMinor: 150_000, budget: { ...BUDGET, remainingMinor: 30_000 } });
    expect(screen.getByText('€300 left of your target of €1,500')).toBeInTheDocument();
    under.view.unmount();
    await open({}, { ...TRIP, targetMinor: 100_000, budget: { ...BUDGET, remainingMinor: -20_000 } });
    expect(screen.getByText('€200 over your target of €1,000')).toBeInTheDocument();
  });

  it('gives each day as text too, and says what has no day', async () => {
    await open();
    const table = screen.getByRole('table', { hidden: true });
    expect(within(table).getAllByRole('row', { hidden: true }).map((row) => row.textContent)).toEqual([
      'DayCost', 'Mon, Mar 1€1,000', 'Tue, Mar 2€185',
    ]);
    expect(screen.getByText(/€15 for activities without a day/)).toBeInTheDocument();
  });

  it('switches an estimate off and on', async () => {
    const { sent } = await open({ [`PATCH ${BASE}/estimates`]: () => ({ ...TRIP, estimateFood: false, version: 2 }) });
    const food = screen.getByRole('checkbox', { name: /Food/ });
    expect(food).toBeChecked();
    await userEvent.click(food);
    expect(food).not.toBeChecked();
    expect(sentTo(sent, `PATCH ${BASE}/estimates`)[0].body).toEqual({ version: 1, food: false });
  });
});

describe('expenses', () => {
  it.each([['Yes', true], ['No', false]])('asks whether the first hotel replaces the estimate: %s', async (answer, replaceEstimate) => {
    const { sent } = await open({ [ADD]: () => ({ ...TRIP, expenses: [expense('e1'), HOTEL], version: 2 }) });
    await fill('Hotel', '450.50', 'accommodation');
    const question = screen.getByRole('group', { name: /replace the rough estimate for accommodation \(€700\)\?/ });
    expect(within(question).getByRole('radio', { name: /^Yes/ })).toBeChecked();
    if (answer === 'No') await userEvent.click(within(question).getByRole('radio', { name: /^No/ }));
    await userEvent.click(button('Add expense'));
    expect(await screen.findByRole('heading', { name: 'Hotel' })).toBeInTheDocument();
    expect(sentTo(sent, ADD).map(({ body }) => body)).toEqual([
      { version: 1, title: 'Hotel', category: 'accommodation', amountMinor: 45_050, date: null, replaceEstimate },
    ]);
  });

  it('does not ask for other categories, a second expense, or an estimate that is off', async () => {
    const { view } = await open();
    await fill('Ferry', '20', 'transport');
    expect(screen.queryByRole('group', { name: /replace/ })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'food');
    expect(screen.queryByRole('group', { name: /replace/ })).toBeNull();
    view.unmount();
    await open({}, { ...TRIP, estimateAccommodation: false });
    await fill('Hotel', '20', 'accommodation');
    expect(screen.queryByRole('group', { name: /replace/ })).toBeNull();
  });

  it('keeps the form with a text when the amount is not clear, and when it is refused', async () => {
    const { sent } = await open({ [ADD]: () => refused('LIMIT_REACHED', 409, { max: 200 }) });
    await fill('Ferry', '1.200', 'transport');
    await userEvent.click(button('Add expense'));
    expect(screen.getByText(/Enter an amount/)).toBeInTheDocument();
    expect(sentTo(sent, ADD)).toHaveLength(0);
    await userEvent.clear(screen.getByLabelText('Amount'));
    await userEvent.type(screen.getByLabelText('Amount'), '1200');
    await userEvent.click(button('Add expense'));
    expect(await screen.findByText('The limit of 200 is reached.')).toBeInTheDocument();
    expect(screen.getByLabelText('What is it for?')).toHaveValue('Ferry');
  });

  it('changes only what was edited, and asks when it becomes the first hotel', async () => {
    const PATCH = `PATCH ${BASE}/expenses/e1`;
    const { sent } = await open({ [PATCH]: () => ({ ...TRIP, version: 2 }) });
    await userEvent.click(button('Edit Tapas'));
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'accommodation');
    expect(screen.getByRole('group', { name: /replace/ })).toBeInTheDocument();
    await userEvent.click(button('Save changes'));
    expect(await screen.findByRole('button', { name: 'Edit Tapas' })).toBeInTheDocument();
    expect(sentTo(sent, PATCH)[0].body).toEqual({ version: 1, category: 'accommodation', replaceEstimate: true });
  });

  it('removes one after asking', async () => {
    const DELETE = `DELETE ${BASE}/expenses/e1`;
    const { sent } = await open({ [DELETE]: () => ({ ...TRIP, expenses: [], version: 2 }) });
    await userEvent.click(button('Remove Tapas'));
    expect(sentTo(sent, DELETE)).toHaveLength(0);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText(/No expenses yet/)).toBeInTheDocument();
    expect(sentTo(sent, DELETE)).toHaveLength(1);
  });

  it('says when its day is outside the trip', async () => {
    await open({}, { ...TRIP, expenses: [expense('e1', { date: '2027-05-01' })] });
    expect(screen.getByText(/outside the trip, so spread over all days/)).toBeInTheDocument();
  });
});

describe('ways to save', () => {
  it('defect 6: lists the largest costs with a link each, and changes no amount', async () => {
    const { sent } = await open();
    const list = within(await screen.findByRole('region', { name: 'Ways to save' }));
    expect(list.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringMatching(/Accommodation.*rough estimate.*€700/i),
      expect.stringMatching(/Food.*rough estimate.*€250/i),
      expect.stringMatching(/Opera.*€180/),
      expect.stringMatching(/Tapas.*€50/),
      expect.stringMatching(/Boat.*€20/),
    ]);
    expect(list.getByRole('link', { name: /Opera/ })).toHaveAttribute('href', '/trips/t1?tab=itinerary#activity-opera');
    expect(list.getByRole('link', { name: /Tapas/ })).toHaveAttribute('href', '/trips/t1?tab=budget#expense-e1');
    expect(list.queryByRole('button')).toBeNull();
    expect(sent.every(({ method }) => method === 'GET')).toBe(true);
  });
});

describe('currency', () => {
  const CURRENCY = `POST ${BASE}/currency`;
  const choose = async () => {
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Currency' }), 'USD');
    await userEvent.click(button('Change to USD'));
  };

  it('asks before it converts', async () => {
    const { sent } = await open({ [CURRENCY]: () => ({ ...TRIP, currency: 'USD', version: 2 }) });
    await choose();
    expect(screen.getByRole('dialog')).toHaveTextContent(/converts every amount/i);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(sentTo(sent, CURRENCY)).toHaveLength(0);
    await userEvent.click(button('Change to USD'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Convert' }));
    expect((await screen.findAllByText('$1,200')).length).toBeGreaterThan(0);
    expect(sentTo(sent, CURRENCY)[0].body).toEqual({ version: 1, currency: 'USD' });
  });

  it('explains when there is no rate', async () => {
    await open({ [CURRENCY]: () => refused('RATES_UNAVAILABLE', 503) });
    await choose();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Convert' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no exchange rate');
    expect(screen.getAllByText('€1,200').length).toBeGreaterThan(0);
  });

  it('never saves an amount that was typed in the old currency as one in the new', async () => {
    const { sent } = await open({ [CURRENCY]: () => ({ ...TRIP, currency: 'JPY', version: 2 }), [ADD]: () => ({ ...TRIP, version: 3 }) });
    await fill('Ferry', '50', 'transport');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Currency' }), 'JPY');
    await userEvent.click(button('Change to JPY'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Convert' }));
    await screen.findAllByText('¥120,000');
    await userEvent.click(button('Add expense'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(sentTo(sent, ADD)).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '6000' } });
    await userEvent.click(button('Add expense'));
    await act(async () => {});
    expect(sentTo(sent, ADD)[0].body).toMatchObject({ version: 2, amountMinor: 6000 });
  });

  it('keeps the currency of an expense that is being typed while the trip changes elsewhere', async () => {
    let trip = TRIP;
    const { sent } = await open({ [`GET ${BASE}`]: () => trip });
    await fill('Ferry', '5', 'transport');
    trip = { ...TRIP, currency: 'JPY', version: 2 };
    await loadTripsAgain();
    await userEvent.type(screen.getByLabelText('Amount'), '0');
    expect(screen.getByLabelText('Amount')).toHaveAccessibleDescription(/In EUR/);
    await userEvent.click(button('Add expense'));
    expect(await screen.findByText(/currency of the trip has changed/)).toBeInTheDocument();
    expect(sentTo(sent, ADD)).toHaveLength(0);
  });

  it('asks before it saves an expense over a change made elsewhere', async () => {
    const PATCH = `PATCH ${BASE}/expenses/e1`;
    let trip = TRIP;
    const { sent } = await open({ [`GET ${BASE}`]: () => trip, [PATCH]: () => refused('STALE_VERSION', 409, { trip }) });
    await userEvent.click(button('Edit Tapas'));
    await userEvent.type(screen.getByLabelText('What is it for?'), '!');
    trip = { ...TRIP, expenses: [expense('e1', { title: 'Dinner' })], version: 2 };
    await loadTripsAgain();
    await userEvent.click(button('Save changes'));
    expect(await screen.findByText('This trip was changed somewhere else')).toBeInTheDocument();
    expect(sentTo(sent, PATCH).map(({ body }) => body)).toEqual([{ version: 1, title: 'Tapas!' }]);
  });
});

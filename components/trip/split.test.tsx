import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { testTrip } from '@/lib/client/testTrip';
import type { SharedCost, SplitView, TripRole, TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const BASE = '/api/v1/trips/t1';
const TRIP: TripView = { ...testTrip([['paris', 'Paris', 3]]), memberCount: 3, currency: 'EUR' };
const PEOPLE = [
  { id: 'u1', name: 'Ana Lima', member: true },
  { id: 'u2', name: 'Vic', member: true },
  { id: 'u3', name: 'Ed', member: true },
];
const cost = (more: Partial<SharedCost> = {}): SharedCost => ({
  id: 'c1',
  title: 'Dinner',
  amountMinor: 3_000,
  currency: 'EUR',
  paidBy: 'u2',
  equal: true,
  shares: ['u1', 'u2', 'u3'].map((personId) => ({ personId, shareMinor: 1_000 })),
  addedBy: 'u2',
  createdAt: '2027-01-05T10:00:00.000Z',
  version: 3,
  editable: true,
  ...more,
});
const EMPTY: SplitView = { people: PEOPLE, expenses: [], balances: [], payments: [], log: [] };
const OWING: SplitView = {
  ...EMPTY,
  expenses: [cost()],
  balances: [
    {
      currency: 'EUR',
      balances: [{ personId: 'u1', minor: -1_000 }, { personId: 'u2', minor: 2_000 }, { personId: 'u3', minor: -1_000 }],
      payments: [
        { fromId: 'u1', toId: 'u2', amountMinor: 1_000, recordable: true },
        { fromId: 'u3', toId: 'u2', amountMinor: 1_000, recordable: false },
      ],
    },
  ],
};

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
});

async function open(split: SplitView, routes: Parameters<typeof fakeServer>[0] = {}, role: TripRole = 'editor') {
  window.history.replaceState(null, '', '/trips/t1?tab=split');
  const sent = fakeServer({ [`GET ${BASE}`]: () => ({ ...TRIP, role }), [`GET ${BASE}/split`]: () => split, ...routes }, ME);
  show(<TripPage id="t1" />);
  await screen.findByRole('region', { name: 'Shared expenses' });
  return sent;
}
const bodies = (sent: ReturnType<typeof fakeServer>, route: string) => sentTo(sent, route).map(({ body }) => body);
const region = (name: string) => within(screen.getByRole('region', { name }));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const user = () => userEvent.setup();

describe('the split tab', () => {
  it('says who pays whom, and records a payment with the balances it was based on', async () => {
    const sent = await open(OWING, { [`POST ${BASE}/split/payments`]: () => EMPTY });
    const owing = region('Who owes whom');
    expect(owing.getByText('Ana Lima (you) pays Vic €10')).toBeInTheDocument();
    expect(owing.getByText('Ed pays Vic €10')).toBeInTheDocument();
    expect(owing.getAllByRole('button', { name: /Mark as settled/ })).toHaveLength(1);
    await user().click(owing.getByRole('button', { name: 'Mark as settled: Ana Lima (you) pays Vic €10' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/does not move any money/)).toBeInTheDocument();
    await user().click(dialog.getByRole('button', { name: 'Mark as settled' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodies(sent, `POST ${BASE}/split/payments`)).toEqual([
      {
        clientToken: expect.any(String),
        fromId: 'u1',
        toId: 'u2',
        amountMinor: 1_000,
        currency: 'EUR',
        fromMinor: -1_000,
        toMinor: 2_000,
      },
    ]);
    expect(region('Who owes whom').getByText('Nobody owes anything.')).toBeInTheDocument();
  });

  it('adds an expense paid by oneself and shared equally by everyone, unless changed', async () => {
    const sent = await open(EMPTY, { [`POST ${BASE}/split/expenses`]: () => OWING }, 'viewer');
    await user().click(button('Add a shared expense'));
    await user().type(screen.getByLabelText('What is it for?'), 'Dinner');
    await user().type(screen.getByLabelText('Amount'), '30.50');
    await user().click(screen.getByRole('checkbox', { name: 'Ed' }));
    await user().click(button('Add expense'));
    await waitFor(() => expect(bodies(sent, `POST ${BASE}/split/expenses`)).toHaveLength(1));
    expect(bodies(sent, `POST ${BASE}/split/expenses`)[0]).toEqual({
      clientToken: expect.any(String),
      title: 'Dinner',
      amountMinor: 3_050,
      currency: 'EUR',
      paidBy: 'u1',
      split: { kind: 'equal', personIds: ['u1', 'u2'] },
    });
  });

  it('takes exact amounts, showing what is left, and sends them only once they add up', async () => {
    const sent = await open(EMPTY, { [`POST ${BASE}/split/expenses`]: () => OWING });
    await user().click(button('Add a shared expense'));
    await user().type(screen.getByLabelText('What is it for?'), 'Room');
    await user().type(screen.getByLabelText('Amount'), '100');
    await user().selectOptions(screen.getByLabelText('Currency'), 'JPY');
    await user().click(screen.getByRole('radio', { name: 'By exact amounts' }));
    await user().type(screen.getByLabelText('Share of Ana Lima (you)'), '60');
    await user().type(screen.getByLabelText('Share of Vic'), '30');
    await user().click(screen.getByRole('checkbox', { name: 'Ed' }));
    expect(screen.getByText('Left to share: ¥10')).toBeInTheDocument();
    await user().click(button('Add expense'));
    expect(await screen.findByText('The amounts must add up to ¥100.')).toBeInTheDocument();
    expect(bodies(sent, `POST ${BASE}/split/expenses`)).toEqual([]);
    await user().clear(screen.getByLabelText('Share of Vic'));
    await user().type(screen.getByLabelText('Share of Vic'), '40');
    await user().click(button('Add expense'));
    await waitFor(() => expect(bodies(sent, `POST ${BASE}/split/expenses`)).toHaveLength(1));
    expect(bodies(sent, `POST ${BASE}/split/expenses`)[0]).toMatchObject({
      amountMinor: 100,
      currency: 'JPY',
      split: { kind: 'exact', shares: [{ personId: 'u1', shareMinor: 60 }, { personId: 'u2', shareMinor: 40 }] },
    });
  });

  it('changes an expense by its version, and loads anew when someone else was first', async () => {
    let latest = OWING;
    const sent = await open(OWING, {
      [`GET ${BASE}/split`]: () => latest,
      [`PATCH ${BASE}/split/expenses/c1`]: () => {
        latest = { ...OWING, expenses: [cost({ title: 'Supper', version: 4 })] };
        return refused('STALE_VERSION', 409);
      },
    });
    await user().click(button('Edit Dinner'));
    expect(screen.getByLabelText('Amount')).toHaveValue('30');
    await user().click(button('Save'));
    expect(await region('Shared expenses').findByText('Supper')).toBeInTheDocument();
    expect(bodies(sent, `PATCH ${BASE}/split/expenses/c1`)[0]).toMatchObject({ version: 3, paidBy: 'u2' });
    expect(screen.getByText(/was changed somewhere else/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount')).toBeNull();
  });

  it('removes only after asking', async () => {
    const sent = await open(OWING, { [`DELETE ${BASE}/split/expenses/c1`]: () => EMPTY });
    await user().click(button('Remove Dinner'));
    await user().click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(bodies(sent, `DELETE ${BASE}/split/expenses/c1`)).toEqual([{ version: 3 }]));
  });

  it('shows those who are gone, payments that can be undone, and who did what when', async () => {
    const split: SplitView = {
      ...EMPTY,
      people: [...PEOPLE, { id: 'x1', name: null, member: false }],
      expenses: [cost({ paidBy: 'x1', editable: false })],
      payments: [{ id: 'p1', fromId: 'u3', toId: 'x1', amountMinor: 500, currency: 'EUR', createdAt: '2027-01-06T10:00:00.000Z', removable: true }],
      log: [
        { id: 'l1', kind: 'changed', actorId: 'u2', title: 'Dinner', amountMinor: 3_000, currency: 'EUR', oldAmountMinor: 2_000, oldCurrency: 'EUR', fromId: null, toId: null, createdAt: '2027-01-07T10:00:00.000Z' },
        { id: 'l2', kind: 'removed', actorId: 'x1', title: 'Taxi', amountMinor: 900, currency: 'EUR', oldAmountMinor: null, oldCurrency: null, fromId: null, toId: null, createdAt: '2027-01-06T10:00:00.000Z' },
      ],
    };
    const sent = await open(split, { [`DELETE ${BASE}/split/payments/p1`]: () => EMPTY }, 'viewer');
    expect(region('Shared expenses').getByText(/Paid by Former member/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Remove) / })).toBeNull();
    expect(screen.getByText(/Vic changed “Dinner” from €20 to €30/)).toBeInTheDocument();
    expect(screen.getByText(/Former member removed “Taxi” \(€9\)/)).toBeInTheDocument();
    await user().click(button('Undo: Ed paid Former member €5'));
    await user().click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(bodies(sent, `DELETE ${BASE}/split/payments/p1`)).toHaveLength(1));
  });
});

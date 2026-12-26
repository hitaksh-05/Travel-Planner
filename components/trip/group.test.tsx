import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, loadTripsAgain, ME, refused, sentTo, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import type { PrivateBudget, TripGroup, TripIdea, TripRole, TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const BASE = '/api/v1/trips/t1';
const TRIP: TripView = {
  ...testTrip([['paris', 'Paris', 3], ['rome', 'Rome', 4, [testActivity('walk', 'Walk', { startTime: '09:30' })]]]),
  memberCount: 3,
  expenses: [{ id: 'e1', title: 'Flight', category: 'transport', amountMinor: 5_000, date: null }],
};
const GROUP: TripGroup = {
  members: [
    { id: 'u9', name: 'Olga', role: 'owner' },
    { id: 'u1', name: 'Ana Lima', role: 'editor' },
    { id: 'u2', name: 'Vic', role: 'viewer' },
  ],
  invites: [],
  friends: [],
};
/** As if the person on the page were the owner. */
const OWNED: TripGroup = {
  members: [{ id: 'u1', name: 'Ana Lima', role: 'owner' }, { id: 'u2', name: 'Vic', role: 'viewer' }, { id: 'u3', name: 'Ed', role: 'editor' }],
  invites: [{ id: 'i1', role: 'viewer', expiresAt: '2027-01-08T10:00:00.000Z' }],
  friends: [],
};
const idea = (id: string, more: Partial<TripIdea> = {}): TripIdea => ({
  id, city: TRIP.stops[1].city, name: 'Gelato', note: '', suggestedBy: 'Vic', removable: false, yes: 2, no: 1, vote: null, ...more,
});
const EMPTY: PrivateBudget = { currency: 'EUR', targetMinor: null, expenses: [] };

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
  Element.prototype.scrollIntoView = () => {};
});

async function open(tab: string, role: TripRole, routes: Parameters<typeof fakeServer>[0] = {}, trip: Partial<TripView> = {}, me = ME) {
  window.history.replaceState(null, '', `/trips/t1?tab=${tab}`);
  const shown = { ...TRIP, role, ...trip };
  const sent = fakeServer(
    {
      [`GET ${BASE}`]: () => shown,
      [`GET ${BASE}/members`]: () => (role === 'owner' ? OWNED : GROUP),
      [`GET ${BASE}/ideas`]: () => [],
      [`GET ${BASE}/my-budget`]: () => EMPTY,
      'GET /api/v1/cities/rome/activities': () => [],
      'GET /api/v1/cities/paris/activities': () => [],
      ...routes,
    },
    me,
  );
  show(<TripPage id="t1" />);
  await screen.findByRole('heading', { level: 1, name: TRIP.title });
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  return sent;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const region = (name: string) => within(screen.getByRole('region', { name }));

describe('for a viewer', () => {
  it.each(['overview', 'destinations', 'activities', 'itinerary', 'budget', 'map', 'share'])('the tab %s offers no change', async (tab) => {
    await open(tab, 'viewer');
    const main = document.body;
    const changing = /edit|remove|drag|move|add|share this|stop|details|currency|target/i;
    expect(within(main).queryAllByRole('button', { name: changing })).toEqual([]);
    expect(within(main).queryAllByRole('link', { name: /add|change|target/i })).toEqual([]);
    expect(within(main).queryAllByRole('combobox')).toEqual([]);
    expect(within(main).queryAllByRole('spinbutton')).toEqual([]);
    for (const box of within(main).queryAllByRole('checkbox')) expect(box).toBeDisabled();
    expect(screen.getByText(/You can view this trip/)).toBeInTheDocument();
  });

  it('shows the route, days and expenses all the same', async () => {
    await open('destinations', 'viewer');
    const route = screen.getByRole('list', { name: 'Your route' });
    expect(within(route).getAllByRole('heading').map((each) => each.textContent)).toEqual(['Paris', 'Rome']);
    expect(route).toHaveTextContent('From Paris to Rome');
  });

  it('shows the days as a list', async () => {
    await open('itinerary', 'viewer');
    expect(screen.getByRole('heading', { name: 'Walk' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'By city' })).toBeNull();
  });
});

it('an editor cannot publish, but sees the link once there is one', async () => {
  await open('share', 'editor', {}, { isPublic: true, shareKey: 'key' });
  expect(screen.getByLabelText('Link to this trip')).toHaveValue(`${window.location.origin}/shared/key`);
  expect(screen.queryByRole('button', { name: 'Stop sharing' })).toBeNull();
});

describe('changes by others', () => {
  it('appear on coming back and every 30 seconds, but not for someone who is alone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let title = 'First';
      const sent = await open('overview', 'editor', { [`GET ${BASE}`]: () => ({ ...TRIP, title: TRIP.title, note: title, role: 'editor' }) });
      title = 'Changed by Olga';
      await act(() => vi.advanceTimersByTimeAsync(30_500));
      expect(await screen.findByText('Changed by Olga')).toBeInTheDocument();
      title = 'And again';
      const before = sentTo(sent, `GET ${BASE}`).length;
      act(() => void window.dispatchEvent(new Event('visibilitychange')));
      expect(await screen.findByText('And again')).toBeInTheDocument();
      expect(sentTo(sent, `GET ${BASE}`)).toHaveLength(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('are not asked for all the time on a trip of one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const sent = await open('overview', 'owner', {}, { memberCount: 1 });
      await act(() => vi.advanceTimersByTimeAsync(95_000));
      expect(sentTo(sent, `GET ${BASE}`)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('take the trip away from someone who was removed', async () => {
    let gone = false;
    await open('overview', 'editor', { [`GET ${BASE}`]: () => (gone ? refused('NOT_FOUND', 404) : { ...TRIP, role: 'editor' }) });
    gone = true;
    await loadTripsAgain();
    await waitFor(() => expect(screen.queryByText(TRIP.title)).toBeNull());
    expect(document.body).not.toHaveTextContent('Rome');
  });
});

describe('members', () => {
  it('are listed by name, and may leave', async () => {
    const sent = await open('group', 'editor', { [`DELETE ${BASE}/members/u1`]: () => null });
    expect(screen.queryByRole('region', { name: 'Invite people' })).toBeNull();
    const list = within(screen.getByRole('list', { name: 'Who is on this trip' })).getAllByRole('listitem');
    expect(list.map((item) => item.textContent)).toEqual(['OlgaOwner', 'Ana Lima (you)Can edit', 'VicCan view']);
    await userEvent.click(button('Leave this trip…'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Your votes and your private budget are deleted');
    await userEvent.click(button('Leave'));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/trips'));
    expect(sentTo(sent, `DELETE ${BASE}/members/u1`)).toHaveLength(1);
  });

  it('are changed and removed by the owner', async () => {
    const less = { ...OWNED, members: OWNED.members.slice(0, 2) };
    const sent = await open('group', 'owner', { [`PATCH ${BASE}/members/u2`]: () => OWNED, [`DELETE ${BASE}/members/u3`]: () => less });
    expect(screen.queryByRole('button', { name: 'Leave this trip…' })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('What Vic may do'), 'Can edit');
    expect(sentTo(sent, `PATCH ${BASE}/members/u2`)[0].body).toEqual({ role: 'editor' });
    await userEvent.click(button('Remove Ed'));
    await userEvent.click(button('Remove'));
    await waitFor(() => expect(screen.queryByText('Ed')).toBeNull());
  });

  it('someone who joins is seen by an owner who was alone', async () => {
    const sent = await open('group', 'owner', {}, { memberCount: 1 });
    await waitFor(() => expect(sentTo(sent, `GET ${BASE}`)).toHaveLength(2));
  });
});

describe('how often members are loaded again', () => {
  const run = async (test: (count: () => number, wait: (seconds: number) => Promise<void>) => Promise<void>, memberCount = 3, answer = () => OWNED) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const sent = await open('group', 'owner', { [`GET ${BASE}/members`]: answer }, { memberCount });
      await test(
        () => sentTo(sent, `GET ${BASE}/members`).length,
        async (seconds) => void (await act(() => vi.advanceTimersByTimeAsync(seconds * 1000))),
      );
    } finally {
      vi.useRealTimers();
    }
  };

  it('every 30 seconds, then every 2 minutes while nothing changes', () =>
    run(async (count, wait) => {
      await wait(31);
      expect(count()).toBe(2);
      await wait(100);
      expect(count()).toBe(2);
      await wait(25);
      expect(count()).toBe(3);
    }));

  it('every 30 seconds again after a change', () => {
    let invites = OWNED.invites;
    return run(
      async (count, wait) => {
        await wait(31);
        invites = [];
        await wait(121);
        expect(count()).toBe(3);
        await wait(31);
        expect(count()).toBe(4);
      },
      3,
      () => ({ ...OWNED, invites }),
    );
  });

  it('only every 2 minutes for someone who is alone', () =>
    run(
      async (count, wait) => {
        await wait(100);
        expect(count()).toBe(1);
        await wait(25);
        expect(count()).toBe(2);
      },
      1,
      () => ({ members: OWNED.members.slice(0, 1), invites: OWNED.invites, friends: [] }),
    ));
});

describe('inviting', () => {
  it('gives a link with the secret after the #, and says that it is shown once', async () => {
    const sent = await open('group', 'owner', { [`POST ${BASE}/invites`]: () => ({ token: 'abc-123', group: OWNED }) });
    const form = region('Invite people');
    await userEvent.selectOptions(form.getByLabelText('They'), 'Can only view the plan, suggest ideas, vote and share expenses');
    await userEvent.click(form.getByRole('button', { name: 'Create a link' }));
    expect(await form.findByLabelText('Invitation link')).toHaveValue(`${window.location.origin}/join#token=abc-123`);
    expect(sentTo(sent, `POST ${BASE}/invites`)[0].body).toEqual({ role: 'viewer' });
    expect(form.getByText(/not shown again/)).toBeInTheDocument();
  });

  it('by email shows no link, and refusals beside the input', async () => {
    let refuse = true;
    const sent = await open('group', 'owner', {
      [`POST ${BASE}/invites`]: () =>
        refuse ? refused('BAD_INPUT', 400, { issues: [{ path: 'email', code: 'invalid_format' }] }) : { token: null, group: OWNED },
    });
    const form = region('Invite people');
    await userEvent.type(form.getByLabelText('Email address (optional)'), 'vic@example.test');
    await userEvent.click(form.getByRole('button', { name: 'Send the invitation' }));
    await waitFor(() => expect(form.getByLabelText('Email address (optional)')).toHaveAccessibleDescription(/Enter an email address/));
    refuse = false;
    await userEvent.click(form.getByRole('button', { name: 'Send the invitation' }));
    expect(await screen.findByText('The invitation was sent.')).toBeInTheDocument();
    expect(form.queryByLabelText('Invitation link')).toBeNull();
    expect(form.getByLabelText('Email address (optional)')).toHaveValue('');
    expect(sentTo(sent, `POST ${BASE}/invites`)[1].body).toEqual({ role: 'editor', email: 'vic@example.test' });
  });

  it('withdraws a link', async () => {
    const sent = await open('group', 'owner', { [`DELETE ${BASE}/invites/i1`]: () => ({ ...OWNED, invites: [] }) });
    await userEvent.click(button(/^Withdraw the link/));
    await waitFor(() => expect(screen.queryByText('Links that work now')).toBeNull());
    expect(sentTo(sent, `DELETE ${BASE}/invites/i1`)).toHaveLength(1);
  });

  it('needs a confirmed address', async () => {
    await open('group', 'owner', {}, {}, { ...ME, emailConfirmed: false });
    expect(screen.queryByRole('button', { name: 'Create a link' })).toBeNull();
  });
});

describe('ideas', () => {
  it('are voted on, and a second press takes the vote back', async () => {
    let mine = idea('i1');
    const sent = await open('group', 'viewer', {
      [`GET ${BASE}/ideas`]: () => [mine],
      [`PUT ${BASE}/ideas/i1/vote`]: ({ body }: { body: unknown }) => [(mine = { ...mine, vote: (body as { vote: 'yes' | null }).vote, yes: 3 })],
    });
    expect(screen.queryByRole('button', { name: /^Add to the plan/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Remove the idea/ })).toBeNull();
    await userEvent.click(button('Yes to Gelato'));
    await waitFor(() => expect(button('Yes to Gelato')).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getByText('3 for, 1 against')).toBeInTheDocument();
    await userEvent.click(button('Yes to Gelato'));
    await waitFor(() => expect(sentTo(sent, `PUT ${BASE}/ideas/i1/vote`).map(({ body }) => body)).toEqual([{ vote: 'yes' }, { vote: null }]));
  });

  it('are added by an editor to the right town', async () => {
    let ideas = [idea('i1', { removable: true }), idea('i2', { name: null, city: { ...TRIP.stops[0].city, key: 'oslo', name: 'Oslo' } })];
    const add = (id: string) => () => {
      ideas = ideas.filter((each) => each.id !== id);
      return { ...TRIP, role: 'editor' };
    };
    const sent = await open('group', 'editor', {
      [`GET ${BASE}/ideas`]: () => ideas,
      [`POST ${BASE}/ideas/i1/add`]: add('i1'),
      [`POST ${BASE}/ideas/i2/add`]: add('i2'),
    });
    await userEvent.click(button('Add to the plan: Gelato'));
    await waitFor(() => expect(screen.queryByText('Gelato')).toBeNull());
    expect(sentTo(sent, `POST ${BASE}/ideas/i1/add`)[0].body).toEqual({ version: TRIP.version, stopId: TRIP.stops[1].id });
    await userEvent.click(button('Add to the plan: Oslo'));
    await waitFor(() => expect(screen.queryByText('Oslo')).toBeNull());
    expect(sentTo(sent, `POST ${BASE}/ideas/i2/add`)[0].body).toEqual({ version: TRIP.version, nights: 1 });
  });

  it('cannot be added while their town is not on the route', async () => {
    await open('group', 'editor', { [`GET ${BASE}/ideas`]: () => [idea('i1', { city: { ...TRIP.stops[0].city, key: 'oslo', name: 'Oslo' } })] });
    expect(screen.getByText('To add it, first add Oslo to the route.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add to the plan/ })).toBeNull();
  });

  it('are suggested: an activity, a listed one, or a town', async () => {
    const sent = await open('group', 'viewer', {
      [`POST ${BASE}/ideas`]: () => [idea('i1')],
      'GET /api/v1/cities/paris/activities': () => [{ key: 'louvre', name: 'The Louvre' }],
      'GET /api/v1/cities': () => [{ key: 'oslo', name: 'Oslo', countryName: 'Norway' }],
    });
    const suggest = async (...steps: (() => Promise<unknown>)[]) => {
      await userEvent.click(button('Suggest something'));
      for (const step of steps) await step();
      await screen.findByRole('button', { name: 'Suggest something' });
      return sentTo(sent, `POST ${BASE}/ideas`).at(-1)!.body;
    };
    const what = (text: string) => () => userEvent.type(screen.getByLabelText('What would you like to do?'), text);
    const submit = () => userEvent.click(button('Suggest it'));
    const rome = () => userEvent.selectOptions(screen.getByLabelText('Where?'), 'Rome');
    expect(await suggest(rome, what('Gelato'), submit)).toEqual({ cityKey: 'rome', name: 'Gelato', note: '' });
    expect(await suggest(what('The Louvre'), submit)).toEqual({ cityKey: 'paris', activityKey: 'louvre', note: '' });
    expect(
      await suggest(
        () => userEvent.selectOptions(screen.getByLabelText('What is it?'), 'A town'),
        () => userEvent.type(screen.getByLabelText('Which town?'), 'osl'),
        async () => userEvent.click(await screen.findByRole('button', { name: /^Suggest Oslo/ })),
      ),
    ).toEqual({ cityKey: 'oslo' });
  });
});

describe('suggesting an activity', () => {
  it('turns into suggesting a town when someone else removes the last stop', async () => {
    let stops = TRIP.stops;
    await open('group', 'editor', { [`GET ${BASE}`]: () => ({ ...TRIP, role: 'editor', stops }) });
    await userEvent.click(button('Suggest something'));
    expect(screen.getByLabelText('Where?')).toBeInTheDocument();
    stops = [];
    await loadTripsAgain();
    expect(await screen.findByLabelText('Which town?')).toBeInTheDocument();
  });
});

describe('the private budget', () => {
  it('says that it is private, and keeps amounts in their own currency', async () => {
    let budget: PrivateBudget = { currency: 'JPY', targetMinor: 10_000, expenses: [{ id: 'p1', title: 'Hat', amountMinor: 12_000 }] };
    const sent = await open('group', 'editor', {
      [`GET ${BASE}/my-budget`]: () => budget,
      [`POST ${BASE}/my-budget/expenses`]: () => budget,
      [`PUT ${BASE}/my-budget`]: () => (budget = { ...budget, targetMinor: 15_000 }),
      [`DELETE ${BASE}/my-budget/expenses/p1`]: () => (budget = { ...budget, expenses: [] }),
    });
    const mine = region('My private budget');
    expect(mine.getByText(/not even its owner/)).toBeInTheDocument();
    expect(mine.getByText(/These amounts are in JPY/)).toBeInTheDocument();
    expect(mine.getByText(/over your target/)).toBeInTheDocument();
    await userEvent.type(mine.getByLabelText('What is it for?'), 'Fan');
    await userEvent.type(mine.getByLabelText('Amount'), 'lots');
    await userEvent.click(mine.getByRole('button', { name: 'Add to my expenses' }));
    expect(mine.getByLabelText('Amount')).toHaveAccessibleDescription(/Enter an amount/);
    await userEvent.clear(mine.getByLabelText('Amount'));
    await userEvent.type(mine.getByLabelText('Amount'), '1500');
    await userEvent.click(mine.getByRole('button', { name: 'Add to my expenses' }));
    await waitFor(() => expect(mine.getByLabelText('Amount')).toHaveValue(''));
    expect(sentTo(sent, `POST ${BASE}/my-budget/expenses`)[0].body).toEqual({ currency: 'JPY', title: 'Fan', amountMinor: 1500 });
    const target = mine.getByLabelText('What I want to spend at most');
    await userEvent.clear(target);
    await userEvent.type(target, '15000');
    await userEvent.click(mine.getByRole('button', { name: 'Save my target' }));
    expect(await mine.findByText(/left of your target/)).toBeInTheDocument();
    await userEvent.click(mine.getByRole('button', { name: 'Remove my expense: Hat' }));
    await waitFor(() => expect(mine.queryByText('Hat')).toBeNull());
  });

  it('asks again for an amount that was typed in a currency that counts no longer', async () => {
    await open('group', 'editor', {
      [`PUT ${BASE}/my-budget`]: () => refused('BAD_INPUT', 400, { issues: [{ path: 'currency', code: 'changed' }] }),
    });
    const mine = region('My private budget');
    await userEvent.type(mine.getByLabelText('What I want to spend at most'), '5');
    await userEvent.click(mine.getByRole('button', { name: 'Save my target' }));
    await waitFor(() => expect(mine.getByLabelText('What I want to spend at most')).toHaveAccessibleDescription(/currency of the trip has changed/));
  });
});

describe('adding friends', () => {
  const FRIENDS = { ...OWNED, friends: [{ id: 'f1', name: 'Ben', left: false }, { id: 'f2', name: 'Cat', left: true }] };

  it('is one press, with what they may do', async () => {
    const sent = await open('group', 'owner', {
      [`GET ${BASE}/members`]: () => FRIENDS,
      [`POST ${BASE}/members`]: () => ({ ...OWNED, friends: [] }),
    });
    const panel = region('Add friends');
    await userEvent.selectOptions(panel.getByLabelText('They'), 'viewer');
    await userEvent.click(panel.getByRole('button', { name: 'Add Ben' }));
    await waitFor(() => expect(sentTo(sent, `POST ${BASE}/members`)[0]?.body).toEqual({ userId: 'f1', role: 'viewer' }));
    expect(await screen.findByText('Ben is on this trip now.')).toBeInTheDocument();
  });

  it('is not offered for someone who left', async () => {
    await open('group', 'owner', { [`GET ${BASE}/members`]: () => FRIENDS });
    expect(screen.queryByRole('button', { name: 'Add Cat' })).toBeNull();
    expect(region('Add friends').getByText(/Cat left this trip/)).toBeInTheDocument();
  });

  it('leads to the friends page when there are none, and is for the owner only', async () => {
    await open('group', 'owner');
    expect(region('Add friends').getByRole('link', { name: 'My friends' })).toHaveAttribute('href', '/profile?tab=friends');
  });

  it('is not shown to others', async () => {
    await open('group', 'editor');
    expect(screen.queryByRole('region', { name: 'Add friends' })).toBeNull();
  });
});

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '@/components/shell/Providers';
import { useLogOut } from '@/components/shell/Session';
import type { TripView } from '@/lib/domain/types';
import * as navigate from './navigate';
import { queryKeys } from './queryClient';
import { fakeServer, ME, refused, sentTo } from './testing';
import { testTrip } from './testTrip';
import { useTrip } from './useTrip';
import { useTripEdit, type TripEdit } from './useTripEdit';

const TRIP = testTrip([['rome', 'Rome', 3]]);
const GET = 'GET /api/v1/trips/t1';
const PATCH = 'PATCH /api/v1/trips/t1';
const ADD = 'POST /api/v1/trips/t1/stops';

const rename = (title: string): TripEdit => ({
  method: 'PATCH', path: '', body: { title }, text: `Name: ${title}`, preview: (trip) => ({ ...trip, title }),
});
const travellers = (count: number): TripEdit => ({
  method: 'PATCH', path: '', body: { travellers: count }, text: `${count} travellers`,
});
const ADD_PARIS: TripEdit = { method: 'POST', path: '/stops', body: { cityKey: 'paris', nights: 1 }, text: 'Add Paris' };

const goTo = vi.fn();
beforeEach(() => {
  window.history.replaceState(null, '', '/trips/t1?tab=destinations');
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});

let client: QueryClient;
async function open() {
  const hook = renderHook(
    () => {
      client = useQueryClient();
      return { ...useTrip('t1'), edit: useTripEdit('t1'), logOut: useLogOut().logOut };
    },
    { wrapper: Providers },
  );
  await waitFor(() => expect(hook.result.current?.trip).toBeDefined());
  await waitFor(() => expect(client.getQueryData(queryKeys.me)).toBeDefined());
  return { ...hook, now: () => hook.result.current, title: () => hook.result.current.edit.show(hook.result.current.trip!).title };
}
type Opened = Awaited<ReturnType<typeof open>>;
const run = (hook: Opened, ...edits: TripEdit[]) => act(async () => void edits.forEach((edit) => void hook.now().edit.run(edit)));

/** A server that keeps the trip and its version, like the real one. */
function server(answer: (body: Record<string, unknown>, count: number) => unknown = () => undefined, first: TripView = TRIP) {
  let trip = first;
  let count = 0;
  const change = async ({ body }: { body: unknown }) => {
    const { version, confirm, ...changes } = body as { version: number; confirm?: true };
    const special = await answer({ version, confirm, ...changes }, ++count);
    if (special !== undefined) return special;
    if (version !== trip.version) return refused('STALE_VERSION', 409, { trip });
    trip = { ...trip, ...changes, version: trip.version + 1 };
    return trip;
  };
  const sent = fakeServer(
    { [GET]: () => trip, [PATCH]: change, [ADD]: change, 'POST /api/auth/sign-out': () => ({ success: true }) },
    ME,
  );
  return { sent, elsewhere: (changes: Partial<TripView>) => (trip = { ...trip, ...changes, version: trip.version + 1 }) };
}
const offline = () => Promise.reject(new TypeError('Failed to fetch'));

describe('saving', () => {
  it('sends one edit at a time, in order, each based on the answer to the one before', async () => {
    let running = 0;
    const { sent } = server(async () => {
      expect(++running).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 20));
      running--;
      return undefined;
    });
    const hook = await open();
    await run(hook, rename('A'), travellers(3), ADD_PARIS);
    expect(hook.now().edit.status).toBe('saving');
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(sent.filter(({ method }) => method !== 'GET').map(({ body }) => body)).toEqual([
      { title: 'A', version: 1 },
      { travellers: 3, version: 2 },
      { cityKey: 'paris', nights: 1, version: 3 },
    ]);
    expect(hook.now().trip).toMatchObject({ title: 'A', travellers: 3, version: 4 });
  });

  it('shows a change at once, and never the old value again on the way', async () => {
    server(() => new Promise((resolve) => setTimeout(resolve, 20)));
    const hook = await open();
    await run(hook, rename('A'));
    const seen = [hook.title()];
    await waitFor(() => {
      seen.push(hook.title());
      expect(hook.now().edit.status).toBe('saved');
    }, { interval: 1 });
    expect(new Set(seen)).toEqual(new Set(['A']));
  });

  it('leaves out a waiting edit that a later one replaces', async () => {
    const { sent } = server(() => new Promise((resolve) => setTimeout(resolve, 10)));
    const hook = await open();
    await run(hook, rename('A'), rename('B'), travellers(4), rename('C'));
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(sentTo(sent, PATCH).map(({ body }) => body)).toEqual([
      { title: 'A', version: 1 },
      { travellers: 4, version: 2 },
      { title: 'C', version: 3 },
    ]);
  });
});

it('keeps a waiting edit that a new order counts on', async () => {
  const sent = fakeServer(
    {
      [GET]: () => TRIP,
      [PATCH]: () => new Promise((resolve) => setTimeout(() => resolve(TRIP), 10)),
      'PATCH /api/v1/trips/t1/activities/a': () => TRIP,
      'PUT /api/v1/trips/t1/stops/s/activity-order': () => TRIP,
    },
    ME,
  );
  const hook = await open();
  const toDay = (dayOffset: number): TripEdit => ({ method: 'PATCH', path: '/activities/a', body: { dayOffset }, text: 'Move' });
  const order: TripEdit = { method: 'PUT', path: '/stops/s/activity-order', body: { dayOffset: 1, activityIds: ['a'] }, text: 'Order' };
  await run(hook, rename('A'), toDay(1), order, toDay(2));
  await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
  expect(sent.filter(({ method }) => method !== 'GET').map(({ method }) => method)).toEqual(['PATCH', 'PATCH', 'PUT', 'PATCH']);
});

describe('failure', () => {
  it('defect 4: restores the old value, says so, and retry sends everything unsaved again in order', async () => {
    let broken = true;
    const { sent } = server(() => (broken ? refused('INTERNAL', 500) : undefined));
    const hook = await open();
    await run(hook, rename('A'), travellers(3));
    await waitFor(() => expect(hook.now().edit.status).toBe('failed'));
    expect(hook.title()).toBe('Spring');
    expect(hook.now().edit.unsaved).toEqual(['Name: A', '3 travellers']);
    expect(sentTo(sent, PATCH)).toHaveLength(1);
    broken = false;
    act(() => hook.now().edit.retry());
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(hook.now().trip).toMatchObject({ title: 'A', travellers: 3 });
    expect(hook.now().edit.unsaved).toEqual([]);
  });

  it('forgets a failed edit once a newer one replaces it, or when dismissed', async () => {
    const { sent } = server((_, count) => (count === 1 || count === 3 ? refused('INTERNAL', 500) : undefined));
    const hook = await open();
    await run(hook, rename('A'));
    await waitFor(() => expect(hook.now().edit.status).toBe('failed'));
    await run(hook, rename('B'));
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    await run(hook, travellers(3));
    await waitFor(() => expect(hook.now().edit.status).toBe('failed'));
    act(() => hook.now().edit.dismiss());
    expect(hook.now().edit.status).toBe('idle');
    expect(sentTo(sent, PATCH)).toHaveLength(3);
  });

  it('does not add a city twice when only the answer was lost', async () => {
    let lose = true;
    const { sent, elsewhere } = server(() => {
      if (!lose) return undefined;
      lose = false;
      elsewhere({ title: 'Saved with Paris' });
      return offline();
    });
    const hook = await open();
    await run(hook, ADD_PARIS);
    await waitFor(() => expect(hook.now().edit.status).toBe('failed'));
    // Coming back to the tab loads the trip again, with the city in it.
    await act(() => client.refetchQueries({ queryKey: queryKeys.trips }));
    act(() => hook.now().edit.retry());
    await waitFor(() => expect(hook.now().edit.conflict).not.toBeNull());
    expect(sentTo(sent, ADD).map(({ body }) => (body as { version: number }).version)).toEqual([1, 1]);
    expect(hook.now().edit.conflict).toMatchObject({ reason: 'unanswered', edits: ['Add Paris'] });
    expect(hook.now().trip?.title).toBe('Saved with Paris');
  });

  it('gives a form its own error and keeps nothing else to retry', async () => {
    server(() => refused('BAD_INPUT', 400, { issues: [{ path: 'title', code: 'too_big' }] }));
    const hook = await open();
    await act(async () => {
      await expect(hook.now().edit.submit(rename('A'))).rejects.toMatchObject({ code: 'BAD_INPUT' });
    });
    expect(hook.now().edit).toMatchObject({ status: 'idle', unsaved: [] });
  });
});

describe('confirmation', () => {
  const details = { kind: 'extend', nights: 2 };
  const ask = ({ confirm }: Record<string, unknown>) => (confirm ? undefined : refused('CONFIRM_REQUIRED', 409, details));

  it('exposes the details, and accept sends the edit again with confirm', async () => {
    const { sent } = server(ask);
    const hook = await open();
    await run(hook, rename('A'));
    await waitFor(() => expect(hook.now().edit.confirm).toEqual(details));
    act(() => hook.now().edit.accept());
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(hook.now().edit.confirm).toBeNull();
    expect(sentTo(sent, PATCH).at(-1)?.body).toEqual({ title: 'A', version: 1, confirm: true });
  });

  it('changes nothing when declined, and goes on with the next edit', async () => {
    const { sent } = server((body) => ('title' in body ? ask(body) : undefined));
    const hook = await open();
    await run(hook, rename('A'), travellers(3));
    await waitFor(() => expect(hook.now().edit.confirm).toEqual(details));
    act(() => hook.now().edit.decline());
    expect(hook.title()).toBe('Spring');
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(sentTo(sent, PATCH)).toHaveLength(2);
    expect(hook.now().trip).toMatchObject({ title: 'Spring', travellers: 3 });
  });

  it('asks only about the last of several quick presses', async () => {
    server((body) => (body.title === 'A' || !body.confirm ? refused('CONFIRM_REQUIRED', 409, { kind: 'extend', nights: body.title === 'A' ? 1 : 2 }) : undefined));
    const hook = await open();
    await run(hook, rename('A'), rename('B'));
    await waitFor(() => expect(hook.now().edit.confirm).toEqual(details));
    act(() => hook.now().edit.accept());
    await waitFor(() => expect(hook.now().trip?.title).toBe('B'));
  });
});

describe('a change made elsewhere', () => {
  const conflict = async () => {
    const pretend = server();
    const hook = await open();
    pretend.elsewhere({ title: 'From the other tab' });
    await run(hook, rename('Mine'), travellers(5));
    await waitFor(() => expect(hook.now().edit.conflict).not.toBeNull());
    return { ...pretend, hook };
  };

  it('loads the new trip and keeps the edits, and apply sends them', async () => {
    const { hook, sent } = await conflict();
    expect(hook.title()).toBe('From the other tab');
    expect(hook.now().edit.conflict).toMatchObject({ reason: 'stale', edits: ['Name: Mine', '5 travellers'] });
    expect(hook.now().edit.status).toBe('idle');
    act(() => hook.now().edit.conflict!.apply());
    await waitFor(() => expect(hook.now().edit.status).toBe('saved'));
    expect(hook.now().edit.conflict).toBeNull();
    expect(hook.now().trip).toMatchObject({ title: 'Mine', travellers: 5 });
    expect(sentTo(sent, PATCH).map(({ body }) => (body as { version: number }).version)).toEqual([1, 2, 3]);
  });

  it('discard drops them', async () => {
    const { hook, sent } = await conflict();
    act(() => hook.now().edit.conflict!.discard());
    expect(hook.now().edit.conflict).toBeNull();
    expect(hook.title()).toBe('From the other tab');
    expect(sentTo(sent, PATCH)).toHaveLength(1);
  });

  it('tells a form what became of its edit', async () => {
    const { elsewhere } = server();
    const hook = await open();
    elsewhere({ note: 'x' });
    let outcome: Promise<string>;
    await act(async () => void (outcome = hook.now().edit.submit(rename('Mine'))));
    await waitFor(() => expect(hook.now().edit.conflict).not.toBeNull());
    act(() => hook.now().edit.conflict!.apply());
    await act(async () => expect(await outcome).toBe('saved'));
  });
});

describe('when the login has ended', () => {
  const stored = () => Object.entries({ ...sessionStorage });

  it('keeps unsent edits, leads to the login, and offers them on the same page afterwards', async () => {
    server(() => refused('LOGIN_REQUIRED', 401));
    const before = await open();
    await run(before, rename('Typed'), travellers(6));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Ftrips%2Ft1%3Ftab%3Ddestinations'));
    before.unmount();

    const { sent } = server();
    const after = await open();
    await waitFor(() => expect(after.now().edit.conflict).toMatchObject({ reason: 'logged-out', edits: ['Name: Typed', '6 travellers'] }));
    expect(sentTo(sent, PATCH)).toHaveLength(0);
    act(() => after.now().edit.conflict!.apply());
    await waitFor(() => expect(after.now().trip).toMatchObject({ title: 'Typed', travellers: 6 }));
    expect(stored()).toEqual([]);
  });

  it('also keeps an edit that had failed before, when another request finds out', async () => {
    server(() => refused('INTERNAL', 500));
    const before = await open();
    await run(before, rename('Typed'));
    await waitFor(() => expect(before.now().edit.status).toBe('failed'));
    act(() => client.setQueryData(queryKeys.me, null));
    await waitFor(() => expect(stored()).toHaveLength(1));
    expect(stored()[0][0]).toContain(ME.id);
  });

  it('keeps a failed edit together with the one that found the login ended', async () => {
    server((_, count) => (count === 1 ? refused('INTERNAL', 500) : refused('LOGIN_REQUIRED', 401)));
    const before = await open();
    await run(before, rename('Failed'));
    await waitFor(() => expect(before.now().edit.status).toBe('failed'));
    await run(before, travellers(6));
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    before.unmount();
    server();
    const after = await open();
    await waitFor(() => expect(after.now().edit.conflict?.edits.toSorted()).toEqual(['6 travellers', 'Name: Failed']));
  });

  it('forgets everything at logout, also what is still on its way', async () => {
    let finish = () => {};
    server(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return refused('LOGIN_REQUIRED', 401);
    });
    sessionStorage.setItem(`draft:${ME.id}:trip-edits:t1`, JSON.stringify([{ ...rename('Old'), preview: undefined }]));
    const hook = await open();
    await waitFor(() => expect(hook.now().edit.conflict).not.toBeNull());
    await run(hook, travellers(2));
    act(() => hook.now().logOut());
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login'));
    await act(async () => {
      finish();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(stored()).toEqual([]);
  });
});

it('says so when an edit fails after its page was left', async () => {
  let finish: (() => void) | undefined;
  server(async () => {
    await new Promise<void>((resolve) => (finish = resolve));
    return refused('INTERNAL', 500);
  });
  function Editor() {
    const { run } = useTripEdit('t1');
    const { trip } = useTrip('t1');
    return trip && <button onClick={() => void run(rename('A'))}>{trip.title}</button>;
  }
  const view = render(<Providers><Editor /></Providers>);
  fireEvent.click(await screen.findByText('Spring'));
  await waitFor(() => expect(finish).toBeDefined());
  view.rerender(<Providers><p>Another page</p></Providers>);
  await act(async () => finish!());
  expect(await screen.findByText(/Name: A.*could not be saved/)).toBeInTheDocument();
});

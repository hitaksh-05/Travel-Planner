import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import type { FriendList } from '@/lib/domain/types';
import { Friends } from './Friends';

const LIST = 'GET /api/v1/friends';
const EMPTY: FriendList = { friends: [], links: [] };
const SOME: FriendList = {
  friends: [{ id: 'f1', name: 'Ben' }, { id: 'f2', name: 'Cat' }],
  links: [{ id: 'l1', expiresAt: '2027-01-08T10:00:00.000Z' }],
};
beforeEach(() => window.history.replaceState(null, '', '/profile?tab=friends'));

const open = async (list: FriendList, routes: Parameters<typeof fakeServer>[0] = {}, me = ME) => {
  const sent = fakeServer({ [LIST]: () => list, ...routes }, me);
  show(<Friends me={me} />);
  await screen.findByRole('region', { name: 'My friends' });
  return sent;
};
const region = (name: string) => within(screen.getByRole('region', { name }));

describe('friends', () => {
  it('makes a link to pass on, shown once', async () => {
    const sent = await open(EMPTY, { 'POST /api/v1/friends/links': () => ({ token: 'abc', list: SOME }) });
    expect(screen.getByText('No friends yet.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create a friend link' }));
    expect(await screen.findByLabelText('Friend link')).toHaveValue(`${window.location.origin}/friend#token=abc`);
    expect(region('My friends').getAllByRole('listitem')).toHaveLength(2);
    expect(sentTo(sent, 'POST /api/v1/friends/links')).toHaveLength(1);
  });

  it('removes a friend only after asking', async () => {
    const sent = await open(SOME, { 'DELETE /api/v1/friends/f1': () => ({ friends: SOME.friends.slice(1), links: [] }) });
    await userEvent.click(screen.getByRole('button', { name: 'Remove Ben' }));
    expect(sent.some(({ method }) => method === 'DELETE')).toBe(false);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByText('Ben')).toBeNull());
    expect(screen.getByText('Cat')).toBeInTheDocument();
  });

  it('withdraws a link', async () => {
    const sent = await open(SOME, { 'DELETE /api/v1/friends/links/l1': () => ({ ...SOME, links: [] }) });
    await userEvent.click(screen.getByRole('button', { name: /^Withdraw/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Withdraw/ })).toBeNull());
    expect(sentTo(sent, 'DELETE /api/v1/friends/links/l1')).toHaveLength(1);
  });

  it('says why a link could not be made', async () => {
    await open(EMPTY, { 'POST /api/v1/friends/links': () => refused('LIMIT_REACHED', 409, { max: 10 }) });
    await userEvent.click(screen.getByRole('button', { name: 'Create a friend link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('10');
  });

  it('needs a confirmed address for a link', async () => {
    await open(EMPTY, {}, { ...ME, emailConfirmed: false });
    expect(screen.queryByRole('button', { name: 'Create a friend link' })).toBeNull();
    expect(screen.getByText(/Confirm your email address/)).toBeInTheDocument();
  });
});

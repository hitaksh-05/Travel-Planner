import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import type { FriendPreview } from '@/lib/domain/types';
import { FriendRequest } from './FriendRequest';

const PREVIEW = 'POST /api/v1/friends/preview';
const ACCEPT = 'POST /api/v1/friends/accept';
const OFFER: FriendPreview = { name: 'Olga', state: 'open' };

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});
const arrive = (address = '/friend#token=secret') => {
  window.history.replaceState(null, '', address);
  return show(<FriendRequest />);
};

describe('a friend link', () => {
  it('shows who it is from, and adds them only when asked to', async () => {
    const sent = fakeServer({ [PREVIEW]: () => OFFER, [ACCEPT]: () => ({ friends: [], links: [] }) }, ME);
    arrive();
    expect(await screen.findByText('Olga wants to be your friend.')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(sentTo(sent, ACCEPT)).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Become friends' }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/profile?tab=friends'));
    expect(sentTo(sent, ACCEPT)[0].body).toEqual({ token: 'secret' });
    expect(localStorage).toHaveLength(0);
    expect(sent.some(({ path }) => path.includes('secret'))).toBe(false);
  });

  it('waits while someone logs in, apart from a trip invitation that waits too', async () => {
    localStorage.setItem('invitation', JSON.stringify({ token: 'trip', until: Date.now() + 10_000 }));
    fakeServer({});
    const { unmount } = arrive();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login?returnTo=%2Ffriend');
    unmount();
    const sent = fakeServer({ [PREVIEW]: () => OFFER }, ME);
    arrive('/friend');
    await screen.findByText('Olga wants to be your friend.');
    expect(sentTo(sent, PREVIEW)[0].body).toEqual({ token: 'secret' });
    expect(localStorage.getItem('invitation')).toContain('trip');
  });

  it.each([
    [{ ...OFFER, state: 'friends' }, /You and Olga are friends already/],
    [{ ...OFFER, state: 'own' }, /This is your own link/],
  ])('has nothing to accept when %j', async (offer, text) => {
    fakeServer({ [PREVIEW]: () => offer }, ME);
    arrive();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Become friends' })).toBeNull();
  });

  it('that no longer works is forgotten', async () => {
    fakeServer({ [PREVIEW]: () => refused('LINK_INVALID', 400) }, ME);
    arrive();
    expect(await screen.findByRole('heading', { name: 'Friend link closed.' })).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  it('needs a confirmed address', async () => {
    fakeServer({ [PREVIEW]: () => OFFER }, { ...ME, emailConfirmed: false });
    arrive();
    expect(await screen.findByText(/confirm your email address/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Become friends' })).toBeNull();
  });
});

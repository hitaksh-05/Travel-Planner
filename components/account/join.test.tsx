import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import type { InvitePreview } from '@/lib/domain/types';
import { Join } from './Join';

const OFFER: InvitePreview = { title: 'Spring', startDate: '2027-03-01', endDate: '2027-03-10', ownerName: 'Olga', role: 'viewer', tripId: null };
const PREVIEW = 'POST /api/v1/invites/preview';
const JOIN = 'POST /api/v1/invites/join';

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});
const arrive = (address = '/join#token=secret') => {
  window.history.replaceState(null, '', address);
  return show(<Join />);
};

describe('an invitation', () => {
  it('shows whose trip it is, and joins only when asked to', async () => {
    const sent = fakeServer({ [PREVIEW]: () => OFFER, [JOIN]: () => ({ tripId: 't9' }) }, ME);
    arrive();
    expect(await screen.findByRole('heading', { name: 'Spring' })).toBeInTheDocument();
    expect(screen.getByText('Olga invites you to a trip.')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(sentTo(sent, JOIN)).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Join this trip' }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/trips/t9'));
    expect(sentTo(sent, JOIN)[0].body).toEqual({ token: 'secret' });
    expect(localStorage).toHaveLength(0);
    // The secret is in no address.
    expect(sent.some(({ path }) => path.includes('secret'))).toBe(false);
  });

  it('waits while someone logs in or signs up, and asks the server for nothing until then', async () => {
    const sent = fakeServer({ [PREVIEW]: () => OFFER });
    const { unmount } = arrive();
    const logIn = await screen.findByRole('link', { name: 'Log in' });
    expect(logIn).toHaveAttribute('href', '/login?returnTo=%2Fjoin');
    expect(screen.getByRole('link', { name: 'Create a free account' })).toHaveAttribute('href', '/signup?returnTo=%2Fjoin');
    expect(sentTo(sent, PREVIEW)).toHaveLength(0);
    unmount();

    const later = fakeServer({ [PREVIEW]: () => OFFER }, ME);
    arrive('/join');
    expect(await screen.findByRole('heading', { name: 'Spring' })).toBeInTheDocument();
    expect(sentTo(later, PREVIEW)[0].body).toEqual({ token: 'secret' });
  });

  it('is not kept for longer than a day', async () => {
    localStorage.setItem('invitation', JSON.stringify({ token: 'secret', until: Date.now() - 1 }));
    fakeServer({}, ME);
    arrive('/join');
    expect(await screen.findByRole('heading', { name: 'Invitation incomplete.' })).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  it('needs a confirmed address', async () => {
    fakeServer({ [PREVIEW]: () => OFFER }, { ...ME, emailConfirmed: false });
    arrive();
    expect(await screen.findByText(/confirm your email address/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join this trip' })).toBeNull();
  });

  it('leads those who have joined already to the trip', async () => {
    fakeServer({ [PREVIEW]: () => ({ ...OFFER, tripId: 't9' }) }, ME);
    arrive();
    expect(await screen.findByRole('link', { name: 'Open the trip' })).toHaveAttribute('href', '/trips/t9');
  });

  it('says so when it no longer works, also when it was withdrawn meanwhile', async () => {
    let works = true;
    const invalid = () => refused('LINK_INVALID', 400);
    fakeServer({ [PREVIEW]: () => (works ? OFFER : invalid()), [JOIN]: invalid }, ME);
    arrive();
    const join = await screen.findByRole('button', { name: 'Join this trip' });
    works = false;
    await userEvent.click(join);
    expect(await screen.findByRole('heading', { name: 'Invitation closed.' })).toBeInTheDocument();
    await waitFor(() => expect(localStorage).toHaveLength(0));
  });

  it('says that the trip is full', async () => {
    fakeServer({ [PREVIEW]: () => OFFER, [JOIN]: () => refused('LIMIT_REACHED', 409, { max: 20 }) }, ME);
    arrive();
    await userEvent.click(await screen.findByRole('button', { name: 'Join this trip' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The limit of 20 is reached.');
  });
});

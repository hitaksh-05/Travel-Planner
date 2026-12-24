import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeServer, ME, sentTo, show } from '@/lib/client/testing';
import { testTrip } from '@/lib/client/testTrip';
import type { Me, TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const BASE = '/api/v1/trips/t1';
const TRIP = testTrip([['rome', 'Rome', 4]]);
const SHARED: TripView = { ...TRIP, isPublic: true, shareKey: 'abc_123', version: 2 };
const LINK = 'http://localhost:3000/shared/abc_123';

async function open(trip: TripView, routes: Parameters<typeof fakeServer>[0] = {}, me: Me = ME) {
  window.history.replaceState(null, '', '/trips/t1?tab=share');
  const sent = fakeServer({ [`GET ${BASE}`]: () => trip, ...routes }, me);
  show(<TripPage id="t1" />);
  await screen.findByRole('heading', { level: 1, name: 'Spring' });
  // The code of this tab is loaded when it is opened.
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  return sent;
}
const button = (name: string) => screen.getByRole('button', { name });
const inDialog = () => within(screen.getByRole('dialog'));

describe('sharing', () => {
  it('defect 2: publishes after saying what others see, and gives the link', async () => {
    const sent = await open(TRIP, { [`POST ${BASE}/publish`]: () => SHARED });
    await userEvent.click(button('Share this trip'));
    const dialog = screen.getByRole('dialog');
    for (const text of [/number of travellers/, /your name/i, /target budget/, /Notes on activities/, /leaves out your expenses/, /always includes both rough estimates/]) {
      expect(dialog).toHaveTextContent(text);
    }
    expect(sentTo(sent, `POST ${BASE}/publish`)).toHaveLength(0);
    await userEvent.click(inDialog().getByRole('button', { name: 'Create the link' }));
    expect(await screen.findByLabelText('Link to this trip')).toHaveValue(LINK);
    expect(sentTo(sent, `POST ${BASE}/publish`)[0].body).toEqual({ version: 1 });
  });

  it('unpublishes after asking', async () => {
    const sent = await open(SHARED, { [`POST ${BASE}/unpublish`]: () => ({ ...SHARED, isPublic: false, version: 3 }) });
    await userEvent.click(button('Stop sharing'));
    expect(sentTo(sent, `POST ${BASE}/unpublish`)).toHaveLength(0);
    await userEvent.click(inDialog().getByRole('button', { name: 'Stop sharing' }));
    expect(await screen.findByRole('button', { name: 'Share this trip' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Link to this trip')).toBeNull();
  });

  it('says "Copied" only if copying worked', async () => {
    await open(SHARED);
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('blocked'));
    await user.click(button('Copy the link'));
    expect(await screen.findByText(/could not be copied/)).toBeInTheDocument();
    expect(screen.queryByText('Copied.')).toBeNull();
    await user.click(button('Copy the link'));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(screen.queryByText(/could not be copied/)).toBeNull();
    expect(write).toHaveBeenLastCalledWith(LINK);
  });

  it('asks people without a confirmed address to confirm it first', async () => {
    await open(TRIP, {}, { ...ME, emailConfirmed: false });
    expect(screen.getByText(/Confirm your email address first/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share this trip' })).toBeNull();
  });
});

import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeServer, ME, sentTo, show } from '@/lib/client/testing';
import { navigation } from '@/lib/client/testNavigation';
import type { SharedTrip } from '@/lib/domain/types';
import { SharedTripView } from './SharedTripView';

const TRIP: SharedTrip = {
  title: 'Spring', note: '', coverUrl: null, startDate: '2027-03-01', endDate: '2027-03-08', travellers: 2,
  currency: 'EUR', ownerName: 'Bo', totalMinor: 120_000, stops: [], legs: [],
};
const COPY = 'POST /api/v1/shared/abc/copy';

function open(me: typeof ME | null, routes: Parameters<typeof fakeServer>[0] = {}) {
  window.history.replaceState(null, '', '/shared/abc');
  const sent = fakeServer(routes, me);
  show(<SharedTripView trip={TRIP} shareKey="abc" />);
  return sent;
}

describe('copying a shared trip', () => {
  it('leads visitors through sign-up or login and back to the copy form', async () => {
    open(null);
    const returnTo = 'returnTo=%2Fshared%2Fabc%23copy';
    expect(await screen.findByRole('link', { name: /Sign up/ })).toHaveAttribute('href', `/signup?${returnTo}`);
    expect(screen.getByRole('link', { name: /Log in/ })).toHaveAttribute('href', `/login?${returnTo}`);
    expect(screen.getByRole('link', { name: 'Copy this trip' })).toHaveAttribute('href', '#copy');
  });

  it('asks for a start date, says what starts empty, and opens the one copy it made', async () => {
    const sent = open(ME, { [COPY]: () => ({ id: 't9' }) });
    const start = await screen.findByLabelText('Start date');
    expect(screen.getByText(/expenses and target budget start empty/)).toBeInTheDocument();
    fireEvent.change(start, { target: { value: '2028-02-28' } });
    expect(screen.getByText('Ends on Mar 6, 2028')).toBeInTheDocument();
    await userEvent.dblClick(screen.getByRole('button', { name: 'Copy this trip' }));
    expect(sentTo(sent, COPY).map(({ body }) => body)).toEqual([{ startDate: '2028-02-28', clientToken: expect.any(String) }]);
    expect(navigation.useRouter().push).toHaveBeenCalledWith('/trips/t9');
  });

  it('labels the total as an estimate that leaves out expenses', () => {
    open(null);
    expect(screen.getByText('Estimated total')).toBeInTheDocument();
    expect(screen.getByText(/rough estimate.*expenses.*not included/)).toBeInTheDocument();
  });
});

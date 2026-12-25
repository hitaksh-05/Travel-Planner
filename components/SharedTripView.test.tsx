import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeServer, ME, sentTo, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import { navigation } from '@/lib/client/testNavigation';
import type { SharedTrip } from '@/lib/domain/types';
import { SharedTripView } from './SharedTripView';

const TRIP: SharedTrip = {
  title: 'Spring', note: '', coverUrl: null, startDate: '2027-03-01', endDate: '2027-03-08', travellers: 2,
  currency: 'EUR', ownerName: 'Bo', totalMinor: 120_000, unpricedActivities: 0, stops: [], legs: [],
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

  it('shows how to get from city to city, with an estimate that says it is one', () => {
    const [rome, bari] = testTrip([['rome', 'Rome', 2], ['bari', 'Bari', 2]]).stops;
    const legs: SharedTrip['legs'] = [{ km: 370, mode: 'train', estimatedMinutes: 330 }];
    fakeServer({}, null);
    const { unmount } = show(<SharedTripView trip={{ ...TRIP, stops: [rome, bari], legs }} shareKey="abc" />);
    expect(screen.getByText('Rome → Bari: Train, about 5 hr 30 min (rough estimate)')).toBeInTheDocument();
    unmount();
    show(<SharedTripView trip={{ ...TRIP, stops: [rome, bari], legs: [{ km: 370, mode: 'ferry', estimatedMinutes: null }] }} shareKey="abc" />);
    expect(screen.getByText('Rome → Bari: Ferry, no time estimate')).toBeInTheDocument();
  });

  it('says which prices are unknown and which are free', () => {
    const { stops } = testTrip([['rome', 'Rome', 2, [testActivity('a', 'Park', { costMinor: null }), testActivity('b', 'Walk', { costMinor: 0 })]]]);
    fakeServer({}, null);
    show(<SharedTripView trip={{ ...TRIP, stops, unpricedActivities: 1 }} shareKey="abc" />);
    expect(screen.getByText('price unknown')).toBeInTheDocument();
    expect(screen.getByText('free')).toBeInTheDocument();
    expect(screen.getByText(/1 activity has no price and is not included/)).toBeInTheDocument();
  });

  it('credits Geoapify and OpenStreetMap if a place came from there, and only then', () => {
    const withSource = (source: 'geoapify' | null) => {
      const { stops } = testTrip([['rome', 'Rome', 2, [testActivity('a', 'Walk'), testActivity('b', 'Tower', { source })]]]);
      return show(<SharedTripView trip={{ ...TRIP, stops }} shareKey="abc" />);
    };
    fakeServer({}, null);
    withSource(null).unmount();
    expect(screen.queryByText(/Powered by/)).toBeNull();
    withSource('geoapify');
    expect(screen.getByRole('link', { name: 'Powered by Geoapify' })).toHaveAttribute('href', 'https://www.geoapify.com/');
    expect(screen.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
  });

  it('tells towns of one name apart', () => {
    const { stops, legs } = testTrip([['a', 'Springfield', 2], ['b', 'Springfield', 2]]);
    const [first, second] = stops;
    first.city = { ...first.city, admin: 'Illinois', countryName: 'United States' };
    second.city = { ...second.city, admin: 'Missouri', countryName: 'United States' };
    fakeServer({}, null);
    show(<SharedTripView trip={{ ...TRIP, stops, legs }} shareKey="abc" />);
    expect(screen.getByRole('heading', { name: 'Springfield, Illinois, United States' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Springfield, Missouri, United States' })).toBeInTheDocument();
  });

  it('labels the total as an estimate that leaves out expenses', () => {
    open(null);
    expect(screen.getByText('Estimated total')).toBeInTheDocument();
    expect(screen.getByText(/rough estimate.*expenses.*not included/)).toBeInTheDocument();
  });
});

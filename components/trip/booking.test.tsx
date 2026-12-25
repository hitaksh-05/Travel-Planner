import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeServer, ME, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import type { Partners } from '@/lib/domain/booking';
import { legsBetween } from '@/lib/domain/travel';
import type { TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const TRIP = testTrip([
  ['paris', 'Paris', 3],
  ['rome', 'Rome', 4, [testActivity('dinner', 'Dinner with Sam')]],
  ['pisa', 'Pisa', 0],
]);

async function open(trip: TripView = TRIP, partners?: Partners) {
  window.history.replaceState(null, '', '/trips/t1?tab=destinations');
  fakeServer({ 'GET /api/v1/trips/t1': () => trip, 'GET /api/v1/cities': () => [] }, ME);
  show(<TripPage id="t1" partners={partners} />);
  await screen.findByRole('list', { name: 'Your route' });
}
const links = () => screen.getAllByRole('link').filter((link) => link.getAttribute('target') === '_blank');
const link = (name: string) => screen.getByRole('link', { name });
const query = (element: HTMLElement) => new URL(element.getAttribute('href')!).searchParams;

describe.each(['owner', 'viewer'] as const)('booking links for the %s', (role) => {
  it('search for each town, its nights and each way between towns, in a new tab', async () => {
    await open({ ...TRIP, role });
    const stay = link('Find a place to stay in Rome on Booking.com');
    expect(query(stay).get('checkin')).toBe('2027-03-04');
    expect(query(stay).get('checkout')).toBe('2027-03-08');
    expect(query(stay).get('group_adults')).toBe('2');
    expect(link('Search tickets and tours in Rome on GetYourGuide')).toBeInTheDocument();
    expect(link('Search travel from Paris to Rome on Rome2rio')).toBeInTheDocument();
    for (const each of links()) {
      expect(each).toHaveAttribute('rel', 'noopener noreferrer');
      expect(each.getAttribute('href')).not.toMatch(/Sam|Ana|example|t1|Spring/);
    }
    // Nobody sleeps in a town of no nights.
    expect(screen.queryByRole('link', { name: /place to stay in Pisa/ })).toBeNull();
    expect(link('Search tickets and tours in Pisa on GetYourGuide')).toBeInTheDocument();
  });
});

it('the search for travel follows the mode and the time that was entered', async () => {
  const [first, second] = TRIP.stops;
  const legs = legsBetween(TRIP.stops, []);
  legs[0] = { ...legs[0], mode: 'flight', depart: { date: '2027-03-03', time: '22:00' } };
  await open({ ...TRIP, legs });
  const flight = link(`Search travel from ${first.city.name} to ${second.city.name} on Google Flights`);
  expect(query(flight).get('q')).toContain('on 2027-03-03');
});

it('says nothing about commission and adds no id without partner accounts', async () => {
  await open();
  expect(screen.queryByText(/commission/i)).toBeNull();
  expect(query(link('Find a place to stay in Rome on Booking.com')).get('aid')).toBeNull();
  expect(screen.getByText(/open other sites/)).toBeInTheDocument();
});

it('adds the ids of partner accounts and says that the site may earn from them', async () => {
  await open(TRIP, { booking: '42' });
  expect(query(link('Find a place to stay in Rome on Booking.com')).get('aid')).toBe('42');
  const note = screen.getByText(/may earn a commission/);
  expect(within(note).getByRole('link', { name: 'How these links work' })).toHaveAttribute('href', '/disclosure');
});

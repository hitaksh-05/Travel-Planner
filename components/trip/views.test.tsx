import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer, ME, refused, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import type { TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';
import { TripMap } from './TripMap';

const BASE = '/api/v1/trips/t1';
const TRIP = testTrip([
  ['paris', 'Paris', 3, [testActivity('louvre', 'Louvre', { dayOffset: 3 })]],
  ['rome', 'Rome', 4, [
    testActivity('walk', 'Walk', { startTime: '09:30' }),
    testActivity('museum', 'Museum', { dayOffset: 2 }),
    testActivity('later', 'Later', { dayOffset: null }),
  ]],
]);

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
});

async function open(query: string, routes: Parameters<typeof fakeServer>[0] = {}) {
  window.history.replaceState(null, '', `/trips/t1?${query}`);
  fakeServer({ [`GET ${BASE}`]: () => TRIP, ...routes }, ME);
  const view = show(<TripPage id="t1" />);
  await screen.findByRole('heading', { level: 1, name: 'Spring' });
  return view;
}
/** The code of this tab is loaded when it is opened. */
async function openDays(view = '') {
  await open(`tab=itinerary${view}`);
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
}
const NAMES = ['Later', 'Louvre', 'Museum', 'Walk'];

describe('timeline, list and calendar', () => {
  it.each(['', '&view=list', '&view=calendar'])('show the same activities: %s', async (view) => {
    await openDays(view);
    const main = screen.getByRole('region', { name: 'Views of your days' });
    for (const name of NAMES) expect(within(main).getAllByText(name).length).toBeGreaterThan(0);
  });

  it('the list has every day of the trip, with both cities on a travel day and empty days', async () => {
    await openDays('&view=list');
    const days = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.closest('section')!);
    expect(days).toHaveLength(11);
    expect(days[3]).toHaveTextContent(/Day 4 · Thu, Mar 4.*Paris.*Louvre.*Rome.*09:30.*Walk/);
    expect(days[1]).toHaveTextContent('Nothing planned yet.');
    expect(days[9]).toHaveTextContent('No city on this day yet.');
    expect(days[10]).toHaveTextContent(/Not scheduled.*Rome.*Later/);
  });

  it('the calendar has weeks, both cities on a travel day, and shows the chosen day', async () => {
    await openDays('&view=calendar');
    const table = screen.getByRole('table');
    // March 1, 2027 is a Monday, in a week that starts on Sunday.
    const weeks = within(table).getAllByRole('row').slice(1);
    expect(weeks).toHaveLength(2);
    expect(within(weeks[0]).getAllByRole('button')).toHaveLength(6);
    const travelDay = within(table).getByRole('button', { name: /Mar 4/ });
    expect(travelDay).toHaveTextContent(/Paris → Rome/);
    await userEvent.click(travelDay);
    expect(travelDay).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: /Day 4/ })).toHaveTextContent(/Louvre.*Walk/);
    expect(within(table).getByRole('button', { name: /Mar 10/ })).toBeInTheDocument();
  });
});

describe('places from Geoapify', () => {
  const withPlace = testTrip([['rome', 'Rome', 4, [testActivity('tower', 'Tower', { source: 'geoapify', costMinor: 500, lat: 1, lng: 1 })]]]);

  it.each(['itinerary', 'itinerary&view=list', 'itinerary&view=calendar', 'map', 'budget'])('are credited in the tab %s', async (tab) => {
    await open(`tab=${tab}`, { [`GET ${BASE}`]: () => withPlace });
    expect(await screen.findByRole('link', { name: 'Powered by Geoapify' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '© OpenStreetMap contributors' }).length).toBeGreaterThan(0);
  });

  it.each(['itinerary', 'budget'])('are not credited in the tab %s when there are none', async (tab) => {
    await open(`tab=${tab}`);
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
    expect(screen.queryByText(/Powered by/)).toBeNull();
  });
});

describe('the map', () => {
  const at = (trip: TripView, places: [number, number][]) =>
    trip.stops.map((stop, i) => ({ ...stop, city: { ...stop.city, lat: places[i][0], lng: places[i][1] } }));
  const LOOP = testTrip([['paris', 'Paris', 2], ['rome', 'Rome', 3], ['paris', 'Paris', 1]]);
  const stops = at(LOOP, [[48.85, 2.35], [41.9, 12.5], [48.85, 2.35]]);

  it('has one marker with both numbers for a city that comes twice, and credits OpenStreetMap', () => {
    const { container } = show(<TripMap stops={stops} />);
    const markers = [...container.querySelectorAll('.leaflet-marker-icon')];
    expect(markers.map((marker) => marker.textContent)).toEqual(['1, 3', '2']);
    expect(screen.getByRole('link', { name: /OpenStreetMap contributors/ })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
  });

  it('has a dot for each planned place whose position is known', () => {
    const [rome] = stops;
    const activities = [testActivity('a', 'Tower', { lat: 48.86, lng: 2.36 }), testActivity('b', 'Dinner')];
    const { container } = show(<TripMap stops={[{ ...rome, activities }]} />);
    const dots = [...container.querySelectorAll('.map-place')];
    expect(dots.map((dot) => dot.getAttribute('aria-label'))).toEqual(['Tower']);
  });

  it('shows names as text in its popups', () => {
    const [stop] = stops;
    const { container } = show(<TripMap stops={[{ ...stop, city: { ...stop.city, name: '<img src=x>' } }]} />);
    act(() => container.querySelector<HTMLElement>('.leaflet-marker-icon')!.click());
    expect(container.querySelector('.leaflet-popup-content')).toHaveTextContent('<img src=x>');
  });

  it('asks for tiles without saying which page they are for', () => {
    // Without a size, no tiles are needed.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    const { container } = show(<TripMap stops={stops} />);
    const tiles = [...container.querySelectorAll<HTMLImageElement>('img.leaflet-tile')];
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      expect(tile.src).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
      expect(tile.referrerPolicy).toBe('strict-origin');
    }
  });

  it('defect 20: leaving its tab at any moment raises no error', async () => {
    const errors = vi.spyOn(console, 'error');
    const onError = vi.fn();
    window.addEventListener('error', onError);
    for (const wait of [0, 1, 20, 100]) {
      const view = await open('tab=map');
      await act(() => new Promise((resolve) => setTimeout(resolve, wait)));
      view.container.querySelector<HTMLElement>('.leaflet-control-zoom-in')?.click();
      view.unmount();
    }
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    window.removeEventListener('error', onError);
    expect(onError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('a conflict', () => {
  it('moves the page so that its message does not cover the field being edited', async () => {
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [top, bottom] = this.matches('[data-problems]') ? [80, 380] : this.matches('input[name="title"]') ? [200, 245] : [0, 0];
      return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) };
    });
    await open('tab=overview', {
      [`PATCH ${BASE}`]: () => refused('STALE_VERSION', 409, { trip: { ...TRIP, version: 5 } }),
    });
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    await userEvent.type(await screen.findByLabelText('Name of the trip'), '!{Enter}');
    expect(await screen.findByText('This trip was changed somewhere else')).toBeInTheDocument();
    await vi.waitFor(() => expect(scrollBy).toHaveBeenCalled());
    // The field starts at 200 and the message ends at 380.
    expect(scrollBy.mock.calls[0][0].top).toBeLessThanOrEqual(-180);
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { navigation } from '@/lib/client/testNavigation';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import type { City, ItineraryDetail, ItinerarySummary } from '@/lib/domain/types';
import { Explore } from './Explore';
import { ItineraryPage } from './ItineraryPage';
import { ItineraryList } from './ItineraryList';

const city = (key: string, name: string, more: Partial<City> = {}): City => ({
  key, name, countryName: 'Italy', countryCode: 'IT', admin: '', region: 'Europe', lat: 0, lng: 0, imageUrl: null, imageCredit: null,
  description: `About ${name}`, costLevel: 'moderate', dailyCostInr: 6000, costFromCountry: false, popularity: 50, ...more,
});
const ROME = city('rome', 'Rome');
const OSAKA = city('osaka', 'Osaka', { countryName: 'Japan', region: 'Asia', costLevel: 'budget' });

const itinerary = (key: string, title: string, dayCount: number, more: Partial<ItinerarySummary> = {}): ItinerarySummary => ({
  key, title, dayCount, description: `About ${title}`, country: 'Italy', region: 'Europe', coverUrl: null,
  travelStyles: ['Culture', 'Food'], bestTime: 'April', budgetCategory: 'moderate', guidePriceInr: 50_000, featured: false,
  activityCount: 6, cities: [ROME, OSAKA], ...more,
});
const ALPS = itinerary('alps', 'Alps', 5, { guidePriceInr: 90_000, featured: true, budgetCategory: 'premium' });
const COAST = itinerary('coast', 'Coast', 9, { guidePriceInr: 20_000 });
const PLAINS = itinerary('plains', 'Plains', 16);

const push = navigation.useRouter().push;
const goTo = vi.fn();
const at = (path: string) => window.history.replaceState(null, '', path);
beforeEach(() => {
  push.mockReset();
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

describe('explore', () => {
  const cities = { 'GET /api/v1/cities': ({ path }: { path: string }) => (path.includes('Asia') ? [OSAKA] : [ROME, OSAKA]) };
  beforeEach(() => at('/explore'));

  it('says when there are more places than it shows', async () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => city(`c${i}`, `City ${i}`));
    fakeServer({ 'GET /api/v1/cities': ({ path }) => (path.includes('few') ? many(29) : many(path.includes('q=') ? 30 : 60)) });
    const view = show(<Explore />);
    expect(await screen.findByText(/^The first 60 destinations\. .*search/i)).toBeInTheDocument();
    for (const [q, text] of [['san', /^The first 30 destinations\. .*search/i], ['few', /^29 destinations$/]] as const) {
      view.unmount();
      at(`/explore?q=${q}`);
      const next = show(<Explore />);
      expect(await screen.findByText(text)).toBeInTheDocument();
      next.unmount();
    }
  });

  it('shows on first load what is saved, and changes it both ways', async () => {
    let savedCityKeys = ['rome'];
    const answer = () => ({ ...ME, savedCityKeys });
    fakeServer({
      ...cities,
      'GET /api/v1/me': answer,
      'PUT /api/v1/me/saved-cities/osaka': () => ((savedCityKeys = ['rome', 'osaka']), answer()),
      'DELETE /api/v1/me/saved-cities/rome': () => ((savedCityKeys = ['osaka']), answer()),
    });
    show(<Explore />);
    const rome = await screen.findByRole('button', { name: 'Save Rome' });
    const osaka = screen.getByRole('button', { name: 'Save Osaka' });
    await waitFor(() => expect(rome).toHaveAttribute('aria-pressed', 'true'));
    expect(osaka).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(osaka);
    await userEvent.click(rome);
    await waitFor(() => expect(savedCityKeys).toEqual(['osaka']));
    expect(osaka).toHaveAttribute('aria-pressed', 'true');
    expect(rome).toHaveAttribute('aria-pressed', 'false');
  });

  it('filters by region and cost level, and starts from the address', async () => {
    at('/explore?costLevel=budget');
    const sent = fakeServer(cities);
    show(<Explore />);
    await userEvent.selectOptions(await screen.findByLabelText('Region'), await screen.findByRole('option', { name: 'Asia' }));
    await waitFor(() => expect(titles()).toEqual(['Osaka']));
    expect(screen.getByLabelText('Cost level')).toHaveValue('budget');
    expect(sentTo(sent, 'GET /api/v1/cities').at(-1)!.path).toBe('/api/v1/cities?region=Asia&costLevel=budget');
    expect(window.location.search).toBe('?region=Asia&costLevel=budget');
  });

  it('ignores a cost level in the address that does not exist', async () => {
    at('/explore?costLevel=free');
    fakeServer(cities);
    show(<Explore />);
    await waitFor(() => expect(titles()).toEqual(['Rome', 'Osaka']));
    expect(screen.getByLabelText('Cost level')).toHaveValue('');
  });

  it('says when there is no match, and leads back to everything', async () => {
    fakeServer({ 'GET /api/v1/cities': ({ path }) => (path.includes('q=') ? [] : [ROME]) });
    show(<Explore />);
    await userEvent.type(await screen.findByLabelText('Search'), 'xyz');
    await screen.findByText('No matching destinations');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(titles()).toEqual(['Rome']));
    expect(screen.getByLabelText('Search')).toHaveValue('');
  });

  it('shows a town of the big list with its place, a placeholder, no description and whose estimate it is', async () => {
    const town = city('springfield-1', 'Springfield', {
      admin: 'Illinois', countryName: 'United States', region: 'North America', description: '', costFromCountry: true,
    });
    fakeServer({ 'GET /api/v1/cities': () => [ROME, town] });
    show(<Explore />);
    const [rome, springfield] = await screen.findAllByRole('article');
    expect(rome).toHaveTextContent('Rough estimate Plan');
    expect(springfield).toHaveTextContent('Illinois, United States · North America');
    expect(springfield).toHaveTextContent('Estimate for United States, from World Bank price data');
    expect(springfield.querySelector('.picture-missing')).toBeInTheDocument();
    expect([...springfield.querySelectorAll('p')].every((text) => text.textContent !== '')).toBe(true);
    expect(screen.getByRole('link', { name: 'GeoNames' })).toBeInTheDocument();
  });

  it('lists the activities of a city, or says how to add some', async () => {
    fakeServer({
      ...cities,
      'GET /api/v1/cities/rome/activities': () => [{ key: 'a', name: 'Colosseum', costInr: 1500, durationMin: 120 }],
      'GET /api/v1/cities/osaka/activities': () => [],
    });
    show(<Explore />);
    const [rome, osaka] = await screen.findAllByRole('article');
    const button = within(rome).getByRole('button', { name: 'Activities in Rome' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(await within(rome).findByText('Colosseum')).toBeInTheDocument();
    expect(rome).toHaveTextContent('₹1,500 per person');
    await userEvent.click(within(osaka).getByRole('button', { name: 'Activities in Osaka' }));
    expect(await within(osaka).findByText(/You can add your own/)).toBeInTheDocument();
    expect(within(osaka).getByRole('link', { name: 'Plan a trip to Osaka' })).toHaveAttribute('href', '/trips/new?city=osaka');
  });
});

describe('places of a city', () => {
  const place = (n: number) => ({ key: `p${n}`, name: `Place ${n}`, costInr: null, source: 'geoapify', openingHours: n === 0 ? 'Mo-Su 10:00-18:00' : null });
  const saved = { 'GET /api/v1/cities/rome/activities': () => [place(0)] };
  const cities = { 'GET /api/v1/cities': () => [ROME] };
  const openRome = async () => {
    show(<Explore />);
    const [rome] = await screen.findAllByRole('article');
    await userEvent.click(within(rome).getByRole('button', { name: 'Activities in Rome' }));
    await within(rome).findByText('Place 0');
    return rome;
  };

  it('are only those that are saved for a visitor, without asking for more', async () => {
    const sent = fakeServer({ ...cities, ...saved });
    const rome = await openRome();
    expect(rome).toHaveTextContent('price unknown');
    expect(rome).toHaveTextContent('Opening hours: Mo-Su 10:00-18:00');
    expect(await within(rome).findByText('Log in to look for more places here.')).toBeInTheDocument();
    expect(within(rome).getByRole('link', { name: 'Powered by Geoapify' })).toBeInTheDocument();
    expect(sent.filter(({ method }) => method === 'POST')).toEqual([]);
  });

  it('are looked up for someone who is logged in, with a picture of the city and its credit', async () => {
    const found = { ...ROME, imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Rome.jpg', imageCredit: 'Bo, CC0' };
    fakeServer({
      ...cities, ...saved, 'GET /api/v1/cities': () => [{ ...ROME, imageUrl: null }],
      'POST /api/v1/cities/rome/places': () => ({ status: 'ready', city: found, activities: Array.from({ length: 12 }, (_, i) => place(i)) }),
    }, ME);
    const rome = await openRome();
    expect(await within(rome).findByRole('link', { name: 'Photo: Bo, CC0' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Rome.jpg');
    expect(rome.querySelector('img')).toHaveAttribute('src', found.imageUrl);
    expect(within(rome).queryByText('Place 11')).toBeNull();
    await userEvent.click(within(rome).getByRole('button', { name: 'Show all 12' }));
    expect(within(rome).getByText('Place 11')).toBeInTheDocument();
  });
});

describe('ready-made trips', () => {
  const list = { 'GET /api/v1/itineraries': () => [ALPS, COAST, PLAINS] };
  beforeEach(() => at('/itineraries'));

  it('are filtered by duration and budget, and sorted', async () => {
    fakeServer(list);
    show(<ItineraryList />);
    await waitFor(() => expect(titles()).toEqual(['Alps', 'Coast', 'Plains']));
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'Lowest guide price');
    expect(titles()).toEqual(['Coast', 'Plains', 'Alps']);
    await userEvent.selectOptions(screen.getByLabelText('Duration'), '15 days or more');
    expect(titles()).toEqual(['Plains']);
    await userEvent.selectOptions(screen.getByLabelText('Budget'), 'High');
    expect(screen.getByText('No itineraries match your filters')).toBeInTheDocument();
  });

  it('call their price a guide price', async () => {
    fakeServer(list);
    show(<ItineraryList />);
    expect((await screen.findAllByRole('article'))[0]).toHaveTextContent('Guide price ₹90,000 per person');
  });
});

describe('one ready-made trip', () => {
  const costBreakdown = { accommodation: 1, food: 2, localTransport: 3, intercityTransport: 4, activities: 5, miscellaneous: 6 };
  const day = { dayNumber: 1, city: ROME, title: 'Old town', description: '', activities: ['Walk'], costInr: 100, foodInr: 25, transportInr: 12, note: '' };
  const DETAIL: ItineraryDetail = { ...ALPS, costBreakdown, days: [day, { ...day, dayNumber: 2 }, { ...day, dayNumber: 3 }] };
  const get = { 'GET /api/v1/itineraries/alps': () => DETAIL };
  const USE = 'POST /api/v1/itineraries/alps/use';
  beforeEach(() => at('/itineraries/alps'));

  it('starts 30 days ahead on the calendar of the traveller', async () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-02T07:30:00Z') });
    fakeServer(get, ME);
    show(<ItineraryPage itineraryKey="alps" />);
    expect(await screen.findByLabelText('Start date')).toHaveValue('2027-03-31');
    expect(screen.getByLabelText('Start date')).toHaveAccessibleDescription('Ends on Apr 2, 2027');
  });

  it('becomes one trip, however often the button is pressed and whatever gets lost', async () => {
    let online = false;
    const sent = fakeServer(
      {
        ...get,
        [USE]: async () => {
          if (online) return { id: 't9' };
          await new Promise((done) => setTimeout(done, 30));
          throw new TypeError('Failed to fetch');
        },
      },
      ME,
    );
    show(<ItineraryPage itineraryKey="alps" />);
    await userEvent.dblClick(await screen.findByRole('button', { name: 'Use this itinerary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection');
    online = true;
    await userEvent.dblClick(screen.getByRole('button', { name: 'Use this itinerary' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/trips/t9'));
    const [first, second, ...more] = sentTo(sent, USE);
    expect(second.body).toEqual(first.body);
    expect(first.body).toEqual({ startDate: expect.any(String), clientToken: expect.any(String) });
    expect(more).toHaveLength(0);
  });

  it('asks a visitor to log in, and leads back here', async () => {
    fakeServer(get);
    show(<ItineraryPage itineraryKey="alps" />);
    expect(await screen.findByRole('link', { name: /Log in to use it/ })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fitineraries%2Falps',
    );
    expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument();
  });

  it('is not found when it does not exist, but can be retried when loading failed', async () => {
    fakeServer();
    const page = show(<ItineraryPage itineraryKey="atlantis" />);
    expect(await screen.findByRole('heading', { level: 1, name: /wandered off route/ })).toBeInTheDocument();
    page.unmount();
    fakeServer({ 'GET /api/v1/itineraries/alps': () => refused('RATE_LIMITED', 429) });
    show(<ItineraryPage itineraryKey="alps" />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

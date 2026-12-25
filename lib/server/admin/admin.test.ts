import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as authRoute } from '@/app/api/auth/[...all]/route';
import { DELETE as deleteCity, PATCH as updateCity } from '@/app/api/v1/admin/cities/[key]/route';
import { GET as listCities, POST as createCity } from '@/app/api/v1/admin/cities/route';
import { DELETE as deleteItinerary, PATCH as updateItinerary } from '@/app/api/v1/admin/itineraries/[key]/route';
import { GET as listItineraries, POST as createItinerary } from '@/app/api/v1/admin/itineraries/route';
import { GET as getOverview } from '@/app/api/v1/admin/overview/route';
import { PATCH as updateUser } from '@/app/api/v1/admin/users/[id]/route';
import { GET as listUsers } from '@/app/api/v1/admin/users/route';
import { GET as getCity } from '@/app/api/v1/cities/[key]/route';
import { GET as getItinerary } from '@/app/api/v1/itineraries/[key]/route';
import { POST as useItinerary } from '@/app/api/v1/itineraries/[key]/use/route';
import { CITIES } from '@/lib/data/cities';
import { READY_MADE_TRIPS } from '@/lib/data/readyMade';
import type { AdminUser } from '@/lib/domain/types';
import { loadCatalogue } from '../catalogue/load';
import type { Db } from '../db/client';
import { activities, catalogueDeletions, cities, itineraries, itineraryDays, savedCities, trips, users } from '../db/schema';
import { loadDemoTrip } from '../sharing/demoTrip';
import { callRoute, testDb } from '../testing';
import { addUsers, fullTrip, parisAndRome, tripApi } from '../trips/testTrips';

let db: Db;
let reset: () => Promise<void>;
/** An admin. */
let ana: string;
/** Not an admin. */
let ben: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [ana, ben] = await addUsers(db);
  await db.update(users).set({ emailVerified: true });
  await db.update(users).set({ role: 'admin' }).where(eq(users.id, ana));
});

const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const issuesOf = (reply: { json: { error: { details?: { issues: { path: string }[] } } } }) =>
  reply.json.error.details && [...new Set(reply.json.error.details.issues.map(({ path }) => path))];
const changeRole = (id: string, role: string, user = ana) =>
  callRoute(updateUser, { user, method: 'PATCH', params: { id }, body: { role } });
const admins = async () => (await db.select().from(users).where(eq(users.role, 'admin'))).map(({ id }) => id).sort();

const city = {
  key: 'porto',
  name: 'Porto',
  aliases: ['Oporto'],
  countryName: 'Portugal',
  countryCode: 'PT',
  admin: 'Porto',
  region: 'Europe',
  lat: 41.15,
  lng: -8.61,
  imageUrl: 'https://img.example/porto.jpg',
  description: 'Bridges and port wine.',
  costLevel: 'moderate',
  dailyCostInr: 7_000,
  popularity: 60,
};
const cityApi = {
  list: (query?: Record<string, string>) => callRoute(listCities, { user: ana, query }),
  create: (body: object = {}) => callRoute(createCity, { user: ana, body: { ...city, ...body } }),
  update: (key: string, body: object) => callRoute(updateCity, { user: ana, method: 'PATCH', params: { key }, body }),
  remove: (key: string) => callRoute(deleteCity, { user: ana, method: 'DELETE', params: { key } }),
};

const day = (cityKey: string, activities: string[] = []) => ({
  cityKey,
  title: `In ${cityKey}`,
  description: 'A day.',
  activities,
  costInr: 1_000,
  foodInr: 300,
  transportInr: 100,
  note: '',
});
const itinerary = {
  key: 'two-cities',
  title: 'Two cities',
  description: 'Short and good.',
  country: 'Italy',
  region: 'Europe',
  coverUrl: null,
  travelStyles: ['Culture'],
  bestTime: 'Spring',
  budgetCategory: 'moderate',
  guidePriceInr: 40_000,
  costBreakdown: {
    accommodation: 10_000,
    food: 10_000,
    localTransport: 5_000,
    intercityTransport: 5_000,
    activities: 5_000,
    miscellaneous: 5_000,
  },
  featured: false,
  published: true,
  days: [day('rome', ['Forum']), day('rome'), day('florence', ['Uffizi'])],
};
const itineraryApi = {
  list: (query?: Record<string, string>) => callRoute(listItineraries, { user: ana, query }),
  create: (body: object = {}) => callRoute(createItinerary, { user: ana, body: { ...itinerary, ...body } }),
  update: (key: string, body: object) =>
    callRoute(updateItinerary, { user: ana, method: 'PATCH', params: { key }, body }),
  remove: (key: string) => callRoute(deleteItinerary, { user: ana, method: 'DELETE', params: { key } }),
};

describe('who may use the admin routes', () => {
  const routes = [
    ['GET overview', getOverview, { method: 'GET' }],
    ['GET users', listUsers, { method: 'GET' }],
    ['PATCH a user', updateUser, { method: 'PATCH', body: { role: 'admin' } }],
    ['GET cities', listCities, { method: 'GET' }],
    ['POST a city', createCity, { method: 'POST', body: city }],
    ['PATCH a city', updateCity, { method: 'PATCH', body: { name: 'X' } }],
    ['DELETE a city', deleteCity, { method: 'DELETE' }],
    ['GET itineraries', listItineraries, { method: 'GET' }],
    ['POST an itinerary', createItinerary, { method: 'POST', body: itinerary }],
    ['PATCH an itinerary', updateItinerary, { method: 'PATCH', body: { featured: false } }],
    ['DELETE an itinerary', deleteItinerary, { method: 'DELETE' }],
  ] as const;

  it.each(routes)('%s: only admins', async (_, handler, request) => {
    // Everything they name exists, so an answer other than 403 would mean it was looked up.
    const params = { id: ben, key: request.method === 'DELETE' ? 'jaipur' : 'italy-classics' };
    expect(errorOf(await callRoute(handler, { ...request, params }))).toEqual([401, 'LOGIN_REQUIRED']);
    expect(errorOf(await callRoute(handler, { ...request, params, user: ben }))).toEqual([403, 'FORBIDDEN']);
    expect(await admins()).toEqual([ana]);
    expect(await db.$count(cities)).toBe(39);
    expect(await db.$count(itineraries)).toBe(12);
  });

  it('reads the role from the database each time, so someone demoted is out at once', async () => {
    const account = { name: 'Cleo', email: 'cleo@example.test', password: 'correct horse 1' };
    const { cookies } = await callRoute(authRoute, { params: { all: 'sign-up/email' }, body: account });
    const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    const role = (value: 'admin' | 'user') => db.update(users).set({ role: value }).where(eq(users.email, account.email));
    expect((await callRoute(getOverview, { cookie })).status).toBe(403);
    await role('admin');
    expect((await callRoute(getOverview, { cookie })).status).toBe(200);
    await role('user');
    expect(errorOf(await callRoute(getOverview, { cookie }))).toEqual([403, 'FORBIDDEN']);
  });
});

describe('the overview', () => {
  it('has totals only', async () => {
    const api = tripApi(ana);
    const trip = await fullTrip(db, api, [[0], []]);
    await parisAndRome(tripApi(ben));
    await db.update(trips).set({ isPublic: true, shareKey: 'k' }).where(eq(trips.id, trip.id));
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ben));
    const [{ id: cityId }] = await db.select().from(cities).limit(1);
    await db.insert(savedCities).values({ userId: ben, cityId });
    // Neither the demo trip nor its owner says anything about people.
    await loadDemoTrip(db);

    expect((await callRoute(getOverview, { user: ana })).json).toEqual({
      users: 2,
      confirmedUsers: 1,
      admins: 1,
      trips: 2,
      sharedTrips: 1,
      cities: 39,
      itineraries: 12,
      savedCities: 1,
      savedItineraries: 0,
    });
  });
});

describe('users', () => {
  it('come in pages of 25, newest first, without anything about their trips', async () => {
    await loadDemoTrip(db);
    await fullTrip(db, tripApi(ben), [[0], []]);
    await db.insert(users).values(
      Array.from({ length: 49 }, (_, i) => ({
        name: `Person ${i}`,
        email: `p${i}@example.test`,
        createdAt: new Date(Date.UTC(2020, 0, 1 + Math.floor(i / 2))),
      })),
    );
    const pages = await Promise.all(
      [undefined, { page: '2' }, { page: '3' }, { page: '4' }].map((query) => callRoute(listUsers, { user: ana, query })),
    );
    expect(pages.map(({ json }) => json.items.length)).toEqual([25, 25, 1, 0]);
    expect(pages.map(({ json }) => ({ ...json, items: 0 }))).toEqual(
      [1, 2, 3, 4].map((page) => ({ items: 0, page, pageSize: 25, total: 51 })),
    );
    const all: AdminUser[] = pages.flatMap(({ json }) => json.items);
    expect(new Set(all.map(({ id }) => id)).size).toBe(51);
    const times = all.map(({ createdAt }) => createdAt);
    expect(times).toEqual([...times].sort().reverse());
    expect(all.find(({ id }) => id === ana)).toEqual({
      id: ana,
      name: 'Ana',
      email: 'ana@example.test',
      emailConfirmed: true,
      role: 'admin',
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    });
    expect(JSON.stringify(pages)).not.toMatch(/Paris and Rome|Pack light|Flight/);
  });

  it.each(['0', '-1', '1.5', 'x', '', '99999999999'])('refuse page %j', async (page) => {
    expect(errorOf(await callRoute(listUsers, { user: ana, query: { page } }))).toEqual([400, 'BAD_INPUT']);
  });

  it('can be made admin and back by an admin', async () => {
    const { status, json } = await changeRole(ben, 'admin');
    expect(status).toBe(200);
    expect(json).toMatchObject({ id: ben, role: 'admin' });
    expect(await admins()).toEqual([ana, ben].sort());
    expect((await changeRole(ben, 'user')).json.role).toBe('user');
    expect(await admins()).toEqual([ana]);
  });

  it('cannot remove their own role, however they write their id', async () => {
    await changeRole(ben, 'admin');
    for (const id of [ana, ana.toUpperCase()]) {
      expect(errorOf(await changeRole(id, 'user'))).toEqual([403, 'FORBIDDEN']);
    }
    expect((await changeRole(ana, 'admin')).json.role).toBe('admin');
    expect(await admins()).toEqual([ana, ben].sort());
  });

  it('leave one admin when admins demote each other at the same moment', async () => {
    for (let round = 0; round < 10; round++) {
      await db.update(users).set({ role: 'admin' });
      const replies = await Promise.all([changeRole(ben, 'user', ana), changeRole(ana, 'user', ben)]);
      expect(replies.map(({ status }) => status).sort()).toEqual([200, 403]);
      expect(await admins()).toHaveLength(1);
    }
  });

  it('must have confirmed their address to become admin', async () => {
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ben));
    expect(errorOf(await changeRole(ben, 'admin'))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect(await admins()).toEqual([ana]);
  });

  it('does not find unknown people or the owner of the demo trip', async () => {
    await loadDemoTrip(db);
    const [system] = await db.select().from(users).where(eq(users.isSystem, true));
    for (const id of ['nope', '00000000-0000-4000-8000-000000000000', system.id]) {
      expect(errorOf(await changeRole(id, 'admin'))).toEqual([404, 'NOT_FOUND']);
    }
    expect(errorOf(await changeRole(ben, 'owner'))).toEqual([400, 'BAD_INPUT']);
    expect(await admins()).toEqual([ana]);
  });
});

describe('cities', () => {
  it('can be created, listed, edited and deleted', async () => {
    const created = await cityApi.create();
    expect(created).toMatchObject({ status: 200, json: city });
    const { aliases, ...seen } = city;
    expect((await callRoute(getCity, { params: { key: 'porto' } })).json).toEqual({ ...seen, costFromCountry: false, imageCredit: null });

    const edited = await cityApi.update('porto', { name: 'Porto e Gaia', imageUrl: '' });
    expect(edited.json).toEqual({ ...city, name: 'Porto e Gaia', imageUrl: null });
    expect(aliases).toEqual(edited.json.aliases);

    const pages = await Promise.all(['1', '2'].map((page) => cityApi.list({ page })));
    expect(pages.map(({ json }) => [json.items.length, json.total])).toEqual([[40, 40], [0, 40]]);
    expect(pages[0].json.pageSize).toBe(50);
    expect(pages.flatMap(({ json }) => json.items)).toContainEqual(edited.json);

    expect((await cityApi.remove('porto')).status).toBe(200);
    expect(errorOf(await cityApi.remove('porto'))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await cityApi.update('porto', { name: 'X' }))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await cityApi.update('porto', {}))).toEqual([404, 'NOT_FOUND']);
  });

  it('can be searched, also by other names, with the count of what was found', async () => {
    await cityApi.create();
    const found = async (q: string) => {
      const { json } = await cityApi.list({ q });
      return [json.total, ...json.items.map(({ key }: { key: string }) => key)];
    };
    expect(await found('oporto')).toEqual([1, 'porto']);
    expect(await found('P%o')).toEqual([0]);
    expect((await found('p'))[0]).toBe(40);
  });

  it.each<[string, object]>([
    ['key', { key: 'Porto!' }],
    ['key', { key: 'paris' }],
    ['name', { name: ' ' }],
    ['name', { name: 'a\nb' }],
    ['name', { name: 'x'.repeat(101) }],
    ['aliases.0', { aliases: ['\u200b'] }],
    ['aliases', { aliases: Array(21).fill('a') }],
    ['countryCode', { countryCode: 'pt' }],
    ['admin', { admin: 'x'.repeat(101) }],
    ['lat', { lat: 90.1 }],
    ['lng', { lng: -181 }],
    ['imageUrl', { imageUrl: 'http://img.example/a.jpg' }],
    ['imageUrl', { imageUrl: 'javascript:alert(1)' }],
    ['description', { description: 'x'.repeat(5_001) }],
    ['costLevel', { costLevel: 'cheap' }],
    ['dailyCostInr', { dailyCostInr: -1 }],
    ['dailyCostInr', { dailyCostInr: 1.5 }],
    ['dailyCostInr', { dailyCostInr: 3_000_000_000 }],
    ['popularity', { popularity: 101 }],
    ['id', { id: 'x' }],
  ])('refuse a wrong %s: %j', async (path, body) => {
    const created = await cityApi.create(body);
    expect(errorOf(created)).toEqual([400, 'BAD_INPUT']);
    expect(issuesOf(created)).toEqual([path]);
    // A key never changes, so sending any is wrong.
    expect(issuesOf(await cityApi.update('rome', body))).toEqual([path]);
    expect(await db.$count(cities)).toBe(39);
  });

  it('cannot be deleted while a trip or a ready-made trip uses them', async () => {
    await parisAndRome(tripApi(ben));
    const used = await cityApi.remove('paris');
    expect(used).toMatchObject({ status: 409, json: { error: { code: 'IN_USE', details: { trips: 1 } } } });
    await cityApi.create();
    await itineraryApi.create({ days: [day('porto'), day('porto')], published: false });
    expect((await cityApi.remove('porto')).json.error.details).toEqual({ trips: 0, itineraries: 1 });
    expect(await db.$count(cities)).toBe(40);
    // Refused deletions are not remembered.
    expect(await db.$count(catalogueDeletions)).toBe(0);
  });
});

describe('ready-made trips', () => {
  it('can be created, listed, edited and deleted', async () => {
    expect(await itineraryApi.create()).toMatchObject({ status: 200, json: itinerary });
    const read = () => callRoute(getItinerary, { params: { key: 'two-cities' } });
    expect((await read()).json).toMatchObject({ title: 'Two cities', dayCount: 3, activityCount: 2 });

    // Only what was sent changes.
    expect((await itineraryApi.update('two-cities', { featured: true })).json).toEqual({ ...itinerary, featured: true });
    const days = [day('florence', ['Uffizi']), day('rome')];
    expect((await itineraryApi.update('two-cities', { days })).json).toEqual({ ...itinerary, featured: true, days });
    const seen = (await read()).json.days as { dayNumber: number; city: { key: string } }[];
    expect(seen.map((d) => [d.dayNumber, d.city.key])).toEqual([[1, 'florence'], [2, 'rome']]);

    // Unpublished ones are gone for everyone else, but still here.
    await itineraryApi.update('two-cities', { published: false });
    expect((await read()).status).toBe(404);
    const { json } = await itineraryApi.list();
    expect(json).toMatchObject({ total: 13, page: 1, pageSize: 25 });
    expect(json.items).toContainEqual({ ...itinerary, featured: true, published: false, days });

    expect((await itineraryApi.remove('two-cities')).status).toBe(200);
    expect(await db.$count(itineraryDays)).toBe(READY_MADE_TRIPS.reduce((sum, trip) => sum + trip.days.length, 0));
    expect(errorOf(await itineraryApi.remove('two-cities'))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await itineraryApi.update('two-cities', {}))).toEqual([404, 'NOT_FOUND']);
  });

  const costBreakdown = { ...itinerary.costBreakdown, food: -1 };
  it.each<[string, object]>([
    ['key', { key: 'a b' }],
    ['key', { key: 'italy-classics' }],
    ['title', { title: '' }],
    ['title', { title: 'x'.repeat(121) }],
    ['description', { description: 'x'.repeat(5_001) }],
    ['coverUrl', { coverUrl: 'http://img.example/a.jpg' }],
    ['travelStyles', { travelStyles: Array(21).fill('a') }],
    ['budgetCategory', { budgetCategory: 'cheap' }],
    ['guidePriceInr', { guidePriceInr: -1 }],
    ['costBreakdown.food', { costBreakdown }],
    ['days', { days: [] }],
    ['days', { days: Array(367).fill(day('rome')) }],
    ['days.1.cityKey', { days: [day('rome'), day('atlantis')] }],
    ['days.0.title', { days: [{ ...day('rome'), title: 'a\nb' }] }],
    ['days.0.activities.1', { days: [day('rome', ['Walk', 'x'.repeat(121)])] }],
    ['days.0.dayNumber', { days: [{ ...day('rome'), dayNumber: 7 }] }],
    ['days.0.costInr', { days: [{ ...day('rome'), costInr: 0.5 }] }],
    // This one is in the catalogue, in Paris.
    ['days.0.activities.0', { days: [day('rome', ['Seine River Evening Dinner Cruise'])] }],
  ])('refuse a wrong %s: %j', async (path, body) => {
    const before = (await itineraryApi.list()).json;
    const created = await itineraryApi.create(body);
    expect(errorOf(created)).toEqual([400, 'BAD_INPUT']);
    expect(issuesOf(created)).toEqual([path]);
    expect(issuesOf(await itineraryApi.update('italy-classics', body))).toEqual([path]);
    expect((await itineraryApi.list()).json).toEqual(before);
  });

  it('keep to what one trip can hold, so that each can be used', async () => {
    const switching = (count: number) => Array.from({ length: count }, (_, i) => day(i % 2 ? 'rome' : 'florence'));
    const walks = (count: number) => Array.from({ length: count }, (_, i) => `W${i}`);
    for (const [days, max] of [
      [switching(51), 50],
      [[day('rome', walks(150)), day('rome', walks(51))], 200],
    ] as const) {
      const reply = await itineraryApi.create({ days });
      expect(errorOf(reply)).toEqual([409, 'LIMIT_REACHED']);
      expect(reply.json.error.details).toEqual({ max });
      expect(errorOf(await itineraryApi.update('italy-classics', { days }))).toEqual([409, 'LIMIT_REACHED']);
    }
    // A day's activities count towards its stop, so two stops can have more together.
    const full = [...switching(48), day('florence', walks(200)), day('rome', walks(200))];
    expect((await itineraryApi.create({ days: full })).status).toBe(200);
    const use = await callRoute(useItinerary, {
      user: ben,
      params: { key: 'two-cities' },
      body: { startDate: '2027-01-01', clientToken: ana },
    });
    expect(use.status).toBe(200);
    expect(use.json.stops).toHaveLength(50);
  });
});

describe('the catalogue load after admin work', () => {
  const load = () => loadCatalogue(db);

  it('leaves edited cities and ready-made trips alone, and still updates the others', async () => {
    await cityApi.update('rome', { description: 'Mine' });
    await itineraryApi.update('italy-classics', { days: [day('rome')] });
    await itineraryApi.update('bali-explorer', {});
    await db.update(cities).set({ description: 'old' }).where(eq(cities.key, 'paris'));
    const { items } = (await itineraryApi.list()).json;
    await load();
    expect((await callRoute(getCity, { params: { key: 'rome' } })).json.description).toBe('Mine');
    expect((await callRoute(getCity, { params: { key: 'paris' } })).json.description).not.toBe('old');
    expect((await itineraryApi.list()).json.items).toEqual(items);
    // Looking without changing anything does not count as an edit.
    const edited = await db.select().from(itineraries).where(sql`${itineraries.adminEditedAt} is not null`);
    expect(edited.map(({ key }) => key)).toEqual(['italy-classics']);
  });

  it('does not bring back what an admin deleted', async () => {
    await itineraryApi.remove('italy-classics');
    // Venice is only in that one.
    expect((await cityApi.remove('venice')).status).toBe(200);
    await load();
    await load();
    expect(await db.$count(cities)).toBe(38);
    expect(await db.$count(cities, eq(cities.key, 'venice'))).toBe(0);
    expect(await db.$count(itineraries)).toBe(11);
  });

  it('still updates the rest after everything of one kind was deleted', async () => {
    for (const { key } of READY_MADE_TRIPS) expect((await itineraryApi.remove(key)).status).toBe(200);
    await db.update(cities).set({ description: 'old' }).where(eq(cities.key, 'paris'));
    await load();
    expect((await callRoute(getCity, { params: { key: 'paris' } })).json.description).not.toBe('old');
    expect(await db.$count(itineraries)).toBe(0);

    for (const { key } of CITIES) expect((await cityApi.remove(key)).status).toBe(200);
    await load();
    expect(await db.$count(cities)).toBe(0);
  });

  it('leaves alone a city an admin deleted and made again', async () => {
    await itineraryApi.remove('italy-classics');
    await cityApi.remove('venice');
    const { json } = await cityApi.create({ key: 'venice', name: 'My Venice' });
    await load();
    expect((await cityApi.update('venice', {})).json).toEqual(json);
    // It does not get the shipped activities, and is still remembered.
    const [{ id }] = await db.select().from(cities).where(eq(cities.key, 'venice'));
    expect(await db.$count(activities, eq(activities.cityId, id))).toBe(0);
    expect(await db.$count(catalogueDeletions, eq(catalogueDeletions.key, 'venice'))).toBe(1);
  });

  it('skips a ready-made trip whose city was deleted', async () => {
    await itineraryApi.remove('italy-classics');
    await cityApi.remove('venice');
    // As if the trip were new in this release.
    await db.delete(catalogueDeletions).where(eq(catalogueDeletions.kind, 'itinerary'));
    await load();
    expect(await db.$count(itineraries, eq(itineraries.key, 'italy-classics'))).toBe(0);
  });

  it('leaves alone an item an admin made under a name that a release also uses', async () => {
    await itineraryApi.remove('italy-classics');
    await itineraryApi.create({ key: 'italy-classics' });
    await load();
    expect((await callRoute(getItinerary, { params: { key: 'italy-classics' } })).json).toMatchObject({
      title: 'Two cities',
      dayCount: 3,
    });
  });

  it('takes turns with a deletion at the same moment', async () => {
    for (let round = 0; round < 5; round++) {
      await Promise.all([load(), cityApi.remove('jaipur'), itineraryApi.remove('rajasthan-heritage'), load()]);
      expect(await db.$count(itineraries, eq(itineraries.key, 'rajasthan-heritage'))).toBe(0);
      await reset();
      [ana, ben] = await addUsers(db);
      await db.update(users).set({ role: 'admin' }).where(eq(users.id, ana));
    }
  });
});

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as publishRoute } from '@/app/api/v1/trips/[id]/publish/route';
import { POST as unpublishRoute } from '@/app/api/v1/trips/[id]/unpublish/route';
import { POST as copyRoute } from '@/app/api/v1/shared/[key]/copy/route';
import SharedTripPage, { generateMetadata } from '@/app/shared/[key]/page';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, cities, exchangeRates, expenses, plannedActivities, stops, tripLegs, tripMembers, trips, users } from '../db/schema';
import { Providers } from '@/components/shell/Providers';
import catalogue from '@/messages/en.catalogue.json';
import common from '@/messages/en.json';
import shared from '@/messages/en.shared.json';
import trip from '@/messages/en.trip.json';
import { callRoute, testDb } from '../testing';
import { addUsers, fullTrip, parisAndRome, tripApi, type TripApi } from '../trips/testTrips';
import { getSharedTrip } from './service';

// Pages run inside a request, which a test does not have.
vi.mock('next/server', async (original) => ({ ...(await original<object>()), connection: async () => {} }));
let visitor = '192.0.2.1';
// The language of the request, and the texts that Next.js would give the server components.
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
vi.mock('@/components/texts/Texts', () => ({ Texts: ({ children }: { children: ReactNode }) => children }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': visitor }) }));

let db: Db;
let reset: () => Promise<void>;
let ana: string;
let ben: string;
let api: TripApi;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [ana, ben] = await addUsers(db);
  await db.update(users).set({ emailVerified: true }).where(eq(users.id, ana));
  api = tripApi(ana);
});

const setVisibility = (handler: typeof publishRoute) => (trip: TripView, user: string | undefined = ana) =>
  callRoute(handler, { user, params: { id: trip.id }, body: { version: trip.version } });
const publish = setVisibility(publishRoute);
const unpublish = setVisibility(unpublishRoute);
const published = async (trip: TripView): Promise<TripView & { shareKey: string }> => {
  const { status, json } = await publish(trip);
  expect(status).toBe(200);
  return json;
};
const START = '2028-02-27';
const copy = (key: string, body: object = {}, user: string | undefined = ben) =>
  callRoute(copyRoute, { user, params: { key }, body: { startDate: START, clientToken: randomUUID(), ...body } });
const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];

const props = (key: string) => ({ params: Promise.resolve({ key }) });
const page = async (key: string) => renderToStaticMarkup(createElement(Providers, { locale: 'en', texts: { ...common, ...catalogue, ...shared, ...trip } } as never, await SharedTripPage(props(key))));
/** What Next.js answers with a 404. */
const isMissing = async (key: string) => {
  for (const part of [SharedTripPage, generateMetadata]) {
    await expect(part(props(key))).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
  }
  await expect(getSharedTrip(key)).rejects.toMatchObject({ code: 'NOT_FOUND', details: undefined });
};

describe('publishing', () => {
  it('defect 2: opens the trip to anyone with the link, until it is unpublished', async () => {
    const before = await parisAndRome(api);
    expect(before).toMatchObject({ isPublic: false, shareKey: null });
    const trip = await published(before);
    expect(trip).toMatchObject({ id: before.id, isPublic: true, version: before.version + 1 });
    expect(await page(trip.shareKey)).toContain('Paris and Rome');

    const hidden = (await unpublish(trip)).json as TripView;
    expect(hidden).toMatchObject({ isPublic: false, version: trip.version + 1 });
    await isMissing(trip.shareKey);
    expect(errorOf(await copy(trip.shareKey))).toEqual([404, 'NOT_FOUND']);

    expect((await published(hidden)).shareKey).toBe(trip.shareKey);
    expect(await page(trip.shareKey)).toContain('Paris and Rome');
  });

  it('gives every trip its own unguessable key', async () => {
    const keys = await Promise.all([1, 2, 3].map(async () => (await published(await parisAndRome(api))).shareKey));
    expect(new Set(keys).size).toBe(3);
    // 6 bits a character, so at least 22 for 128 bits.
    for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it('needs a confirmed email address, but unpublishing does not', async () => {
    const trip = await published(await parisAndRome(api));
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ana));
    expect(errorOf(await publish(trip))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect((await unpublish(trip)).json.isPublic).toBe(false);
    const other = await parisAndRome(api);
    expect(errorOf(await publish(other))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect((await api.get(other.id)).json).toEqual(other);
  });

  it.each([
    ['publishing', publish],
    ['unpublishing', unpublish],
  ])('%s is only for the owner, logged in and up to date', async (_, change) => {
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, ben));
    const trip = await published(await parisAndRome(api));
    expect(errorOf(await change(trip, ben))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await change({ ...trip, id: 'nope' }))).toEqual([404, 'NOT_FOUND']);
    await db.insert(tripMembers).values({ tripId: trip.id, userId: ben, role: 'editor' });
    expect(errorOf(await change(trip, ben))).toEqual([403, 'FORBIDDEN']);
    expect(errorOf(await change({ ...trip, version: trip.version - 1 }))).toEqual([409, 'STALE_VERSION']);
    const loggedOut = await callRoute(change === publish ? publishRoute : unpublishRoute, {
      params: { id: trip.id },
      body: { version: trip.version },
    });
    expect(errorOf(loggedOut)).toEqual([401, 'LOGIN_REQUIRED']);
    expect((await api.get(trip.id)).json).toEqual({ ...trip, memberCount: 2 });
  });

  it('treats unknown, malformed, differently written and unpublished keys alike', async () => {
    const { shareKey, ...trip } = await published(await parisAndRome(api));
    const swapped = shareKey.replace(/[a-z]/i, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
    const { shareKey: closed } = await published(await parisAndRome(api)).then(async (t) => {
      await unpublish(t);
      return t;
    });
    const wrong = [swapped, closed, 'A'.repeat(32), trip.id, `${shareKey} `, `${shareKey}\0`, `${shareKey}%`, '', '%', "'", 'x'.repeat(5000), '\ud800'];
    const replies = new Set<string>();
    for (const key of wrong) {
      await isMissing(key);
      const { status, json } = await copy(key);
      replies.add(JSON.stringify([status, { ...json.error, ref: undefined }]));
    }
    expect([...replies]).toEqual([JSON.stringify([404, { code: 'NOT_FOUND' }])]);
  });
});

/** Two activities on day 0 and one without a day in Paris, one in Rome; expenses, target and notes. */
async function secretTrip(): Promise<TripView & { shareKey: string }> {
  const { id, stops: route } = await fullTrip(db, api, [[0, 0, null], [2]]);
  const note = 'SECRET-activity-note';
  for (const stop of route) await db.update(plannedActivities).set({ note }).where(eq(plannedActivities.stopId, stop.id));
  await db.update(expenses).set({ title: 'SECRET-expense', amountMinor: 7_654_321 }).where(eq(expenses.tripId, id));
  await db.update(trips).set({ targetMinor: 8_765_432 }).where(eq(trips.id, id));
  await db.insert(tripLegs).values({
    tripId: id, fromStopId: route[0].id, toStopId: route[1].id, mode: 'car', costMinor: 6_543_219, costCurrency: 'INR',
    departDate: '2027-03-04', departTime: '05:41', arriveDate: '2027-03-05', arriveTime: '19:43',
  });
  return published((await api.get(id)).json);
}

describe('what others see', () => {
  it('defect 13: is exactly the listed fields', async () => {
    const trip = await secretTrip();
    const shared = await getSharedTrip(trip.shareKey);
    const activity = {
      activityKey: null,
      category: 'other',
      imageUrl: null,
      startTime: null,
      durationMin: null,
      costMinor: 1_000,
      costBasis: 'person',
      source: null,
    };
    const city = (key: string) => {
      const found = trip.stops.find((stop) => stop.city.key === key)!.city;
      expect(Object.keys(found).sort()).toEqual(
        ['admin', 'countryCode', 'countryName', 'imageCredit', 'imageUrl', 'key', 'lat', 'lng', 'name'].sort(),
      );
      return found;
    };
    // `toStrictEqual`, so that an extra field fails even when it is undefined.
    expect(shared).toStrictEqual({
      title: 'Paris and Rome',
      note: 'Pack light',
      coverUrl: 'https://img.example/a.jpg',
      startDate: '2027-03-01',
      endDate: '2027-03-10',
      travellers: 2,
      currency: 'INR',
      ownerName: 'Ana',
      totalMinor: expect.any(Number),
      unpricedActivities: 0,
      stops: [
        {
          city: city('paris'),
          arrival: '2027-03-01',
          departure: '2027-03-04',
          activities: [
            { ...activity, name: 'Paris 0', dayOffset: 0, position: 0, startTime: '09:30' },
            { ...activity, name: 'Paris 1', dayOffset: 0, position: 1 },
            { ...activity, name: 'Paris 2', dayOffset: null, position: 2 },
          ],
        },
        {
          city: city('rome'),
          arrival: '2027-03-04',
          departure: '2027-03-08',
          activities: [{ ...activity, name: 'Rome 0', dayOffset: 2, position: 0, startTime: '09:30' }],
        },
      ],
      legs: [{ km: trip.legs[0].km, mode: 'car', estimatedMinutes: trip.legs[0].estimatedMinutes }],
    });
  });

  it('defect 13: leaves private things out of the page and its metadata', async () => {
    const trip = await secretTrip();
    const everything = [
      await page(trip.shareKey),
      JSON.stringify(await generateMetadata(props(trip.shareKey))),
      JSON.stringify(await getSharedTrip(trip.shareKey)),
    ].join('\n');
    // It does show the rest.
    for (const text of ['Ana', 'Pack light', 'Paris 0', 'Rome 0', '09:30', 'Not scheduled']) {
      expect(everything).toContain(text);
    }
    const ids = [ana, trip.id, ...trip.stops.flatMap((s) => [s.id, ...s.activities.map((a) => a.id)]), ...trip.expenses.map((e) => e.id)];
    for (const secret of ['SECRET', '7654321', '76,543', '8765432', '87,654', '6543219', '65,432', '05:41', '19:43', 'ana@example.test', ...ids]) {
      expect(everything).not.toContain(secret);
    }
    expect(everything).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  });

  it('defect 13: has a total that does not depend on expenses, the target or the estimate switches', async () => {
    const trip = await secretTrip();
    const { shareKey } = trip;
    const { totalMinor } = await getSharedTrip(shareKey);
    const daily = new Map((await db.select().from(cities)).map((city) => [city.key, city.dailyCostInr]));
    // 40% of the daily cost each night and 30% each day, for 2 people in paise; Rome also has its last day.
    const [paris, rome] = [daily.get('paris')!, daily.get('rome')!];
    const estimates = (0.4 * (3 * paris + 4 * rome) + 0.3 * (3 * paris + 5 * rome)) * 2 * 100;
    expect(totalMinor).toBe(estimates + 4 * 1_000 * 2);

    // Replacing an estimate switches it off, which would show that there is an expense.
    const hotel = { title: 'Hotel', category: 'accommodation', amountMinor: 123, replaceEstimate: true };
    expect((await api.addExpense(trip.id, { version: trip.version, ...hotel })).json.estimateAccommodation).toBe(false);
    expect((await getSharedTrip(shareKey)).totalMinor).toBe(totalMinor);
    await db.update(trips).set({ estimateFood: false, targetMinor: 1 }).where(eq(trips.id, trip.id));
    await db.delete(expenses).where(eq(expenses.tripId, trip.id));
    expect((await getSharedTrip(shareKey)).totalMinor).toBe(totalMinor);
  });

  it('review focus 2: shows names in any script exactly, and HTML as text', async () => {
    const title = '"><script>alert(1)</script>';
    const trip = await published(await parisAndRome(api));
    await db.update(trips).set({ title, note: 'رحلة 👨‍👩‍👧 <img src=x onerror=alert(2)>' }).where(eq(trips.id, trip.id));
    await db.update(users).set({ name: '<b>Ana</b>' }).where(eq(users.id, ana));
    const html = await page(trip.shareKey);
    expect(html).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('رحلة 👨‍👩‍👧 &lt;img');
    for (const raw of ['<script', '<img src=x', '<b>']) expect(html).not.toContain(raw);
    expect((await getSharedTrip(trip.shareKey)).title).toBe(title);
  });

  it('keeps unknown prices unknown, for visitors and in a copy', async () => {
    const trip = await published(await parisAndRome(api));
    await db.insert(plannedActivities).values([
      { stopId: trip.stops[0].id, name: 'Unknown', position: 0 },
      { stopId: trip.stops[0].id, name: 'Free', position: 1, costMinor: 0 },
    ]);
    const shared = await getSharedTrip(trip.shareKey);
    expect(shared.unpricedActivities).toBe(1);
    expect(shared.stops[0].activities.map(({ costMinor }) => costMinor)).toEqual([null, 0]);
    const { json } = await copy(trip.shareKey);
    expect(json.stops[0].activities.map((each: { costMinor: number | null }) => each.costMinor)).toEqual([null, 0]);
  });

  it('says which places have to be credited, and does so on the page', async () => {
    const trip = await published(await parisAndRome(api));
    await db.update(activities).set({ source: 'geoapify', placeId: '1' }).where(eq(activities.key, 'act-paris-1'));
    expect(await page(trip.shareKey)).not.toContain('Powered by Geoapify');
    const { json } = await api.addActivity(trip.id, trip.stops[0].id, { version: trip.version, activityKey: 'act-paris-1', dayOffset: 0 });
    expect(json.stops[0].activities[0].source).toBe('geoapify');
    expect((await getSharedTrip(trip.shareKey)).stops[0].activities[0].source).toBe('geoapify');
    expect(await page(trip.shareKey)).toContain('Powered by Geoapify');
    expect((await copy(trip.shareKey)).json.stops[0].activities[0].source).toBe('geoapify');
  });

  it('review focus 5: a past one-day trip without cities is shown too', async () => {
    const { json } = await api.create({ title: 'Day out', startDate: '2020-02-29', endDate: '2020-02-29' });
    const { shareKey } = await published(json);
    expect(await getSharedTrip(shareKey)).toMatchObject({ totalMinor: 0, stops: [] });
    expect(await page(shareKey)).toContain('Day out');
  });

  it('is not read from the database without end for one address', async () => {
    const { shareKey } = await published(await parisAndRome(api));
    for (let i = 0; i < 60; i++) expect(await page(shareKey)).toContain('Paris and Rome');
    const refused = await page(shareKey);
    expect(refused).toContain('Too many visits');
    expect(refused).not.toContain('Paris and Rome');
    const { title, robots } = await generateMetadata(props(shareKey));
    expect(title).toBe('Too many visits just now');
    expect(robots).toMatchObject({ index: false });
    // Guessing keys counts as well, and says nothing about them.
    expect(await page('no-such-key')).toBe(refused);
    visitor = '192.0.2.2';
    expect(await page(shareKey)).toContain('Paris and Rome');
  });

  it('loads pictures without telling their sites which page they are on', async () => {
    const images = (await page((await secretTrip()).shareKey)).match(/<img [^>]*>/g)!;
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image.toLowerCase()).toContain('referrerpolicy="no-referrer"');
  });
});

describe('the preview in chat apps', () => {
  it('has a title, description and image, and asks search engines to stay away', async () => {
    const trip = await secretTrip();
    const metadata = await generateMetadata(props(trip.shareKey));
    const description = 'Paris → Rome · Mar 1, 2027 – Mar 10, 2027';
    const images = ['https://img.example/a.jpg'];
    expect(metadata).toMatchObject({
      title: 'Paris and Rome',
      description,
      robots: { index: false, follow: false },
      openGraph: { title: 'Paris and Rome', description, images },
      twitter: { card: 'summary_large_image', title: 'Paris and Rome', description, images },
    });
  });

  it('has an image without a cover too: of the first city that has one, else a general one', async () => {
    const trip = await published(await parisAndRome(api));
    const image = async () => ((await generateMetadata(props(trip.shareKey))).openGraph?.images as string[])[0];
    expect(await image()).toBe(trip.stops[0].city.imageUrl);
    await db.update(cities).set({ imageUrl: null }).where(eq(cities.key, 'paris'));
    expect(await image()).toBe(trip.stops[1].city.imageUrl);
    await db.update(cities).set({ imageUrl: null }).where(eq(cities.key, 'rome'));
    expect(await image()).toMatch(/^https:/);
  });
});

describe('copying', () => {
  it('makes a private trip of the copier’s own, without the owner’s private figures', async () => {
    const source = await secretTrip();
    await db
      .update(trips)
      .set({ currency: 'USD', inrRate: 0.0111, estimateAccommodation: false, estimateFood: false })
      .where(eq(trips.id, source.id));
    await db.insert(exchangeRates).values({ currency: 'USD', rate: 0.02, date: '2027-01-02' });
    const original = (await api.get(source.id)).json as TripView;

    const { status, json } = await copy(source.shareKey);
    expect(status).toBe(200);
    const mine = json as TripView;
    expect(mine).toMatchObject({
      title: 'Paris and Rome (copy)',
      note: '',
      coverUrl: 'https://img.example/a.jpg',
      startDate: START,
      endDate: '2028-03-07',
      travellers: 2,
      currency: 'USD',
      targetMinor: null,
      estimateAccommodation: true,
      estimateFood: true,
      isPublic: false,
      shareKey: null,
      version: 1,
      role: 'owner',
      legs: [{ mode: 'car', depart: null, arrive: null, minutes: null, costMinor: null }],
      expenses: [],
      unplannedNights: 2,
    });
    const bare = (trip: TripView) =>
      trip.stops.map(({ city, nights, activities }) => ({
        city,
        nights,
        activities: activities.map((activity) => ({ ...activity, id: '', note: '' })),
      }));
    expect(bare(mine)).toEqual(bare(original));
    const ids = (trip: TripView) => trip.stops.flatMap((s) => [s.id, ...s.activities.map((a) => a.id)]).concat(trip.id);
    expect(ids(mine).filter((id) => ids(original).includes(id))).toEqual([]);
    expect(JSON.stringify(mine)).not.toContain('SECRET');
    const [row] = await db.select().from(trips).where(eq(trips.id, mine.id));
    expect(row).toMatchObject({ inrRate: 0.0111, createdBy: ben });
    // What the shared page promised is what the copy costs.
    expect(mine.budget.totalMinor).toBe((await getSharedTrip(source.shareKey)).totalMinor);
    expect(errorOf(await api.get(mine.id))).toEqual([404, 'NOT_FOUND']);

    // Changing the copy leaves the original alone, and deleting the original leaves the copy.
    const theirs = tripApi(ben);
    const [stop] = mine.stops;
    const { json: changed } = await theirs.removeStop(mine.id, stop.id, { version: 1, confirm: true });
    expect((await theirs.update(mine.id, { version: changed.version, title: 'Mine' })).status).toBe(200);
    expect((await api.get(source.id)).json).toEqual(original);
    const kept = (await theirs.get(mine.id)).json;
    await api.remove(source.id, { version: original.version });
    expect((await theirs.get(mine.id)).json).toEqual(kept);
  });

  it('keeps the link to catalogue activities', async () => {
    const trip = await parisAndRome(api);
    const { json } = await api.addActivity(trip.id, trip.stops[1].id, { version: 1, activityKey: 'act-rome-2', dayOffset: 1 });
    const source = await published(json);
    const mine = (await copy(source.shareKey)).json as TripView;
    const { id, ...rest } = source.stops[1].activities[0];
    expect(mine.stops[1].activities).toEqual([{ ...rest, id: expect.any(String) }]);
    expect(mine.stops[1].activities[0].id).not.toBe(id);
    expect(rest.activityKey).toBe('act-rome-2');
  });

  it('works for your own trip', async () => {
    const source = await published(await parisAndRome(api));
    const { status, json } = await copy(source.shareKey, {}, ana);
    expect(status).toBe(200);
    expect(json.id).not.toBe(source.id);
    expect((await api.list()).json).toHaveLength(2);
  });

  it('shortens a long name to fit " (copy)", without cutting a character in two', async () => {
    const trip = await published(await parisAndRome(api));
    const titleOf = async (title: string) => {
      await db.update(trips).set({ title }).where(eq(trips.id, trip.id));
      return (await copy(trip.shareKey)).json.title;
    };
    expect(await titleOf('x'.repeat(113))).toBe(`${'x'.repeat(113)} (copy)`);
    expect(await titleOf('x'.repeat(120))).toBe(`${'x'.repeat(113)} (copy)`);
    expect(await titleOf('😀'.repeat(120))).toBe(`${'😀'.repeat(113)} (copy)`);
    // The family is 5 code points, of which only 3 would fit.
    expect(await titleOf(`${'x'.repeat(110)}👨‍👩‍👧`)).toBe(`${'x'.repeat(110)} (copy)`);
    // One "character" longer than all the room there is, alone and after an invisible one, is cut.
    const long = `e${'\u0301'.repeat(118)}`;
    expect(await titleOf(long)).toBe(`e${'\u0301'.repeat(112)} (copy)`);
    expect(await titleOf(`\u200b${long}`)).toBe(`\u200be${'\u0301'.repeat(111)} (copy)`);
    expect(await titleOf(`${'x'.repeat(112)} ${'y'.repeat(7)}`)).toBe(`${'x'.repeat(112)} (copy)`);
  });

  it('review focus 1: sent twice makes one trip, also after the original was unpublished', async () => {
    const source = await published(await parisAndRome(api));
    const clientToken = randomUUID();
    const replies = await Promise.all([1, 2, 3].map(() => copy(source.shareKey, { clientToken })));
    await unpublish(source);
    for (const { status, json } of [...replies, await copy(source.shareKey, { clientToken })]) {
      expect(status).toBe(200);
      expect(json).toEqual(replies[0].json);
    }
    expect((await tripApi(ben).list()).json).toHaveLength(1);
  });

  it('copies the largest trip there can be', async () => {
    const trip = await parisAndRome(api);
    const [{ cityId }] = await db.select().from(stops).where(eq(stops.id, trip.stops[0].id));
    const added = await db
      .insert(stops)
      .values(Array.from({ length: 48 }, (_, i) => ({ tripId: trip.id, cityId, position: i + 2, nights: 0 })))
      .returning({ id: stops.id });
    for (const { id } of [...trip.stops, ...added]) {
      await db
        .insert(plannedActivities)
        .values(Array.from({ length: 200 }, (_, i) => ({ stopId: id, name: `Walk ${i}`, dayOffset: 0, position: i })));
    }
    const { shareKey } = await published(trip);
    const { status, json } = await copy(shareKey);
    expect(status).toBe(200);
    expect((json as TripView).stops.map(({ activities }) => activities.length)).toEqual(Array(50).fill(200));
  });

  it('needs a login', async () => {
    const { shareKey } = await published(await parisAndRome(api));
    const reply = await callRoute(copyRoute, {
      params: { key: shareKey },
      body: { startDate: START, clientToken: randomUUID() },
    });
    expect(errorOf(reply)).toEqual([401, 'LOGIN_REQUIRED']);
    expect(await db.$count(trips)).toBe(1);
  });

  it.each([
    ['no start date', { startDate: undefined }],
    ['a date that does not exist', { startDate: '2027-02-29' }],
    ['a date from which the trip would end too late', { startDate: '2199-12-30' }],
    ['no token', { clientToken: undefined }],
    ['an unknown field', { title: 'Mine' }],
  ])('refuses %s', async (_, body) => {
    const { shareKey } = await published(await parisAndRome(api));
    expect(errorOf(await copy(shareKey, body))).toEqual([400, 'BAD_INPUT']);
    expect(await db.$count(trips)).toBe(1);
  });
});

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Finding, TripCheck } from '@/lib/domain/check';
import type { TripView } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { activities, cities, dismissedFindings, tripMembers } from '../db/schema';
import { testDb } from '../testing';
import { addUsers, parisAndRome, tripApi, type TripApi } from '../trips/testTrips';
import { lacksHolidays, publicHolidays } from './holidays';

describe('public holidays', () => {
  it('knows those of a whole country, in English', () => {
    const italy = publicHolidays('IT', '2027-03-01', '2027-04-30');
    expect(italy?.map(({ date }) => date)).toEqual(['2027-03-28', '2027-03-29', '2027-04-25']);
    expect(italy?.[1].name).toBe('Easter Monday');
    expect(publicHolidays('GB', '2027-12-30', '2028-01-01')).toMatchObject([{ date: '2028-01-01' }]);
  });

  it('gives every day of a long one, and not the evening before', () => {
    const dates = publicHolidays('TR', '2027-05-01', '2027-05-31')?.map(({ date }) => date);
    expect(dates).toEqual(['2027-05-01', '2027-05-16', '2027-05-17', '2027-05-18', '2027-05-19']);
    expect(publicHolidays('IL', '2027-04-20', '2027-04-24')?.map(({ date }) => date)).toEqual(['2027-04-22']);
  });

  it('says that it does not know a country', () => {
    expect(publicHolidays('IQ', '2027-01-01', '2027-12-31')).toBeNull();
    expect(publicHolidays('??', '2027-01-01', '2027-12-31')).toBeNull();
  });
});

it('knows the countries whose list leaves out holidays', () => {
  expect(['IN', 'TH', 'FJ', 'GY', 'PH'].filter((code) => !lacksHolidays(code))).toEqual([]);
  expect(['IT', 'FR', 'SG', 'LK'].filter(lacksHolidays)).toEqual([]);
});

describe('checking a trip', () => {
  let db: Db;
  let reset: () => Promise<void>;
  let [ana, ben] = ['', ''];
  let api: TripApi;
  let trip: TripView;

  beforeAll(async () => ({ db, reset } = await testDb()));
  beforeEach(async () => {
    await reset();
    [ana, ben] = await addUsers(db);
    api = tripApi(ana);
    trip = await parisAndRome(api);
  });

  const check = async (by = api): Promise<TripCheck> => (await by.check(trip.id)).json;
  const keys = ({ findings }: { findings: Finding[] }) => findings.map(({ key }) => key);

  it('finds what is closed, from the opening hours of the place', async () => {
    const [{ place }] = await db
      .select({ place: activities })
      .from(activities)
      .innerJoin(cities, eq(cities.id, activities.cityId))
      .where(eq(cities.key, 'paris'))
      .limit(1);
    await db.update(activities).set({ openingHours: 'Tu-Su 09:00-18:00; Mo off' }).where(eq(activities.id, place.id));
    // March 1, 2027 is a Monday.
    const added = await api.addActivity(trip.id, trip.stops[0].id, { version: trip.version, activityKey: place.key, dayOffset: 0 });
    expect(added.status).toBe(200);
    const { findings, notChecked } = await check();
    expect(findings[0]).toMatchObject({ code: 'closed', level: 'problem', name: place.name, dismissed: false });
    expect(notChecked).toMatchObject({ hours: 0, holidays: [] });
  });

  it('does not call the holidays of a country checked if its list is incomplete', async () => {
    expect((await check()).notChecked).toMatchObject({ holidays: [], incompleteHolidays: [] });
    await db.update(cities).set({ countryCode: 'IN', countryName: 'India' }).where(eq(cities.key, 'rome'));
    expect((await check()).notChecked).toMatchObject({ holidays: [], incompleteHolidays: ['India'] });
  });

  it('dismisses a finding for the trip, and brings it back', async () => {
    expect(keys(await check())).toContain('unplannedNights:2');
    const done = await api.dismissFinding(trip.id, { version: trip.version, key: 'unplannedNights:2', dismissed: true });
    expect(done).toMatchObject({ status: 200, json: { id: trip.id, version: trip.version + 1 } });
    const isDismissed = async () => (await check()).findings.find(({ key }) => key === 'unplannedNights:2')?.dismissed;
    expect(await isDismissed()).toBe(true);
    await api.dismissFinding(trip.id, { version: trip.version + 1, key: 'unplannedNights:2', dismissed: false });
    expect(await isDismissed()).toBe(false);
  });

  it('refuses what is not a finding, and an old version', async () => {
    const unknown = await api.dismissFinding(trip.id, { version: trip.version, key: 'anything', dismissed: true });
    expect(unknown).toMatchObject({ status: 400, json: { error: { details: { issues: [{ path: 'key', code: 'unknown' }] } } } });
    const old = await api.dismissFinding(trip.id, { version: trip.version - 1, key: 'unplannedNights:2', dismissed: true });
    expect(old).toMatchObject({ status: 409, json: { error: { code: 'STALE_VERSION' } } });
    expect(await db.$count(dismissedFindings)).toBe(0);
  });

  it('is for members only, and viewers cannot dismiss', async () => {
    const other = tripApi(ben);
    const body = { version: trip.version, key: 'unplannedNights:2', dismissed: true };
    expect((await other.check(trip.id)).status).toBe(404);
    expect((await other.dismissFinding(trip.id, body)).status).toBe(404);
    expect((await other.check(randomUUID())).status).toBe(404);
    expect((await tripApi().check(trip.id)).status).toBe(401);
    await db.insert(tripMembers).values({ tripId: trip.id, userId: ben, role: 'viewer' });
    expect((await other.check(trip.id)).status).toBe(200);
    expect((await other.dismissFinding(trip.id, body)).status).toBe(403);
  });

  it('forgets what was dismissed when the trip is deleted', async () => {
    const { json } = await api.dismissFinding(trip.id, { version: trip.version, key: 'unplannedNights:2', dismissed: true });
    expect((await api.remove(trip.id, { version: json.version })).status).toBeLessThan(300);
    expect(await db.$count(dismissedFindings)).toBe(0);
  });
});

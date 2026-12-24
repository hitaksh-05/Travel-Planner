import { eq } from 'drizzle-orm';
import { DEMO_SHARE_KEY, DEMO_TRIP, type DemoStop } from '@/lib/data/demoTrip';
import { addDays, todayLocal } from '@/lib/domain/dates';
import { inrToMinor } from '@/lib/domain/money';
import { findCityIds } from '../catalogue/cityIds';
import { holdDeletions } from '../catalogue/load';
import type { Db, Tx } from '../db/client';
import { trips, users } from '../db/schema';
import { logger } from '../logger';
import { findCatalogueActivity, insertPlannedActivities } from '../trips/activityQueries';
import { findStops, insertStops, insertTrip, updateTripRow } from '../trips/queries';

/**
 * Not an email address, so no form accepts it: nobody can log in, sign up,
 * reset a password or change an address with it. The database refuses to give
 * this account an address or a role.
 */
const OWNER = { name: 'GlobeTrotter', email: 'demo-trip-owner', isSystem: true };
const TOKEN = '00000000-0000-4000-8000-000000000001';
const DAYS_AHEAD = 60;

/** Adds the demo trip, or moves the one there is to 60 days from now, so that it never lies in the past for long. */
export async function loadDemoTrip(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const { stops, ...details } = DEMO_TRIP;
    const startDate = addDays(todayLocal(new Date(), 'UTC'), DAYS_AHEAD);
    const endDate = addDays(startDate, stops.reduce((sum, { nights }) => sum + nights, 0));

    const [existing] = await tx.select({ id: trips.id }).from(trips).where(eq(trips.shareKey, DEMO_SHARE_KEY));
    if (existing) return updateTripRow(tx, existing.id, { startDate, endDate });
    await holdDeletions(tx);
    if (!(await hasEverything(tx, stops))) {
      logger.warn('demo_trip_skipped');
      return;
    }

    const [owner] = await tx
      .insert(users)
      .values(OWNER)
      .onConflictDoUpdate({ target: users.email, set: { name: OWNER.name } })
      .returning({ id: users.id });
    const { id } = await insertTrip(tx, {
      ...details,
      startDate,
      endDate,
      createdBy: owner.id,
      clientToken: TOKEN,
      isPublic: true,
      shareKey: DEMO_SHARE_KEY,
    });
    await addRoute(tx, id, stops);
  });
}

/** Whether the catalogue still has these. An admin may have deleted a city, or made it again without its activities. */
async function hasEverything(tx: Tx, route: DemoStop[]): Promise<boolean> {
  const cityIds = await findCityIds(tx, route.map(({ cityKey }) => cityKey));
  for (const { cityKey, activities } of route) {
    const cityId = cityIds.get(cityKey);
    if (!cityId) return false;
    for (const { key } of activities) if (!(await findCatalogueActivity(tx, cityId, key))) return false;
  }
  return true;
}

/** Fills a new trip in rupees with stops and catalogue activities. */
export async function addRoute(tx: Tx, tripId: string, route: DemoStop[]): Promise<void> {
  const cityIds = await findCityIds(tx, route.map(({ cityKey }) => cityKey));
  await insertStops(tx, tripId, route.map(({ cityKey, nights }) => ({ cityId: cityIds.get(cityKey)!, nights })));
  for (const [i, stop] of (await findStops(tx, tripId)).entries()) {
    for (const [position, { key, dayOffset, startTime }] of route[i].activities.entries()) {
      const found = await findCatalogueActivity(tx, stop.cityId, key);
      if (!found) throw new Error(`No activity ${key} in ${route[i].cityKey}.`);
      const { costInr, ...activity } = found;
      const costMinor = costInr === null ? null : inrToMinor(costInr, 'INR', 1);
      await insertPlannedActivities(tx, [{ ...activity, stopId: stop.id, dayOffset, startTime, position, costMinor }]);
    }
  }
}

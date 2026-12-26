import { eq } from 'drizzle-orm';
import { citySummaryFields } from '../catalogue/queries';
import type { Tx } from '../db/client';
import { cities, groupPlans } from '../db/schema';

/** The trip's search, with its starting town. It holds nothing about a member. */
export async function findPlan(tx: Tx, tripId: string) {
  const [row] = await tx
    .select({ plan: groupPlans, start: citySummaryFields, costLevel: cities.costLevel })
    .from(groupPlans)
    .leftJoin(cities, eq(cities.id, groupPlans.startCityId))
    .where(eq(groupPlans.tripId, tripId));
  return row;
}

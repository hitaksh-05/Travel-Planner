import { and, eq, isNotNull } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { activities, dismissedFindings, plannedActivities, stops } from '../db/schema';

/** The opening hours that are known, by the id of the planned activity. */
export async function findOpeningHours(tx: Tx, tripId: string): Promise<Map<string, string>> {
  const rows = await tx
    .select({ id: plannedActivities.id, hours: activities.openingHours })
    .from(plannedActivities)
    .innerJoin(stops, eq(stops.id, plannedActivities.stopId))
    .innerJoin(activities, eq(activities.id, plannedActivities.activityId))
    .where(and(eq(stops.tripId, tripId), isNotNull(plannedActivities.dayOffset), isNotNull(activities.openingHours)));
  return new Map(rows.map(({ id, hours }) => [id, hours!]));
}

export async function findDismissed(tx: Tx, tripId: string): Promise<Set<string>> {
  const rows = await tx
    .select({ key: dismissedFindings.key })
    .from(dismissedFindings)
    .where(eq(dismissedFindings.tripId, tripId));
  return new Set(rows.map(({ key }) => key));
}

export async function addDismissed(tx: Tx, tripId: string, key: string): Promise<void> {
  await tx.insert(dismissedFindings).values({ tripId, key }).onConflictDoNothing();
}

export async function deleteDismissed(tx: Tx, tripId: string, key: string): Promise<void> {
  await tx.delete(dismissedFindings).where(and(eq(dismissedFindings.tripId, tripId), eq(dismissedFindings.key, key)));
}

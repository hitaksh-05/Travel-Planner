import { and, eq } from 'drizzle-orm';
import type { Wish } from '@/lib/domain/fair';
import { ANSWERS_NEEDED } from '@/lib/domain/fair';
import { convertMinor, inrToMinor, minorDigits } from '@/lib/domain/money';
import type { FairRound, FairView } from '@/lib/domain/types';
import { findCityIds } from '../catalogue/cityIds';
import type { Tx } from '../db/client';
import { groupPlans, groupWishes } from '../db/schema';
import { badInput } from '../http';
import { latestRateBetween } from '../rates/service';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';
import { findPlan } from './queries';
import type { StoredRound } from './round';
import type { Answer, Basics } from './schemas';

// The only file that reads `group_wishes`. Of another member it sends nothing:
// only how many answered, and places that the group as a whole can afford.

export function getFair(userId: string, tripId: string): Promise<FairView> {
  return readTogether(async (tx) => loadFair(tx, userId, await requireTrip(tx, userId, tripId)));
}

export function setBasics(userId: string, tripId: string, { startKey, days }: Basics): Promise<FairView> {
  return asMember(userId, tripId, 'edit', async (tx, trip) => {
    const startCityId = (await findCityIds(tx, [startKey])).get(startKey);
    if (!startCityId) return badInput([{ path: 'startKey', code: 'unknown' }]);
    await tx
      .insert(groupPlans)
      .values({ tripId, startCityId, days })
      .onConflictDoUpdate({ target: groupPlans.tripId, set: { startCityId, days } });
    return loadFair(tx, userId, trip);
  });
}

export function setAnswer(userId: string, tripId: string, input: Answer): Promise<FairView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { budgetMinor, currency } = input;
    const { rate } = await latestRateBetween(tx, currency, 'INR');
    const budgetInr = Math.floor(convertMinor(budgetMinor, currency, 'INR', rate) / 10 ** minorDigits('INR'));
    await tx
      .insert(groupWishes)
      .values({ ...input, tripId, userId, budgetInr })
      .onConflictDoUpdate({ target: [groupWishes.tripId, groupWishes.userId], set: { ...input, budgetInr } });
    return loadFair(tx, userId, trip);
  });
}

export function removeAnswer(userId: string, tripId: string): Promise<FairView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    await tx.delete(groupWishes).where(and(eq(groupWishes.tripId, tripId), eq(groupWishes.userId, userId)));
    return loadFair(tx, userId, trip);
  });
}

async function loadFair(tx: Tx, userId: string, trip: TripRow): Promise<FairView> {
  const found = await findPlan(tx, trip.id);
  const [mine] = await tx
    .select()
    .from(groupWishes)
    .where(and(eq(groupWishes.tripId, trip.id), eq(groupWishes.userId, userId)));
  const answered = await tx.$count(groupWishes, eq(groupWishes.tripId, trip.id));
  const round = found?.plan.round;
  return {
    start: found?.start ?? null,
    days: found?.plan.days ?? null,
    mine: mine
      ? { budgetMinor: mine.budgetMinor, currency: mine.currency, wishes: mine.wishes as Wish[] }
      : null,
    answered,
    waiting: mine !== undefined && !mine.counted && (found?.plan.counted ?? 0) > 0,
    round: round && answered >= ANSWERS_NEEDED ? shownRound(round, trip, mine?.budgetInr) : null,
  };
}

/** In the trip's currency, and with what only the person who asks may be told. */
function shownRound({ startName, days, places }: StoredRound, trip: TripRow, myInr?: number): FairRound {
  const money = (inr: number) => inrToMinor(inr, trip.currency, trip.inrRate);
  return {
    startName,
    days,
    currency: trip.currency,
    places: places.map(({ lowInr, highInr, ...place }) => ({
      ...place,
      lowMinor: money(lowInr),
      highMinor: money(highInr),
      aboveMine: myInr !== undefined && highInr > myInr,
    })),
  };
}

export function suggestPlaces(userId: string, tripId: string): Promise<FairView> {
  return getFair(userId, tripId);
}

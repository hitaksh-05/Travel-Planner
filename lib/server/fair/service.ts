import { and, eq, inArray } from 'drizzle-orm';
import {
  ANSWERS_NEEDED,
  busFare,
  ceilingFor,
  choosePlaces,
  PLACES_SUGGESTED,
  rankPlaces,
  ROUNDS_A_DAY,
  type Wish,
} from '@/lib/domain/fair';
import { convertMinor, inrToMinor, minorDigits } from '@/lib/domain/money';
import type { FairRound, FairView } from '@/lib/domain/types';
import { findCityIds } from '../catalogue/cityIds';
import type { Tx } from '../db/client';
import { friendships, groupCounted, groupPlans, groupWishes } from '../db/schema';
import { badInput } from '../http';
import type { Visitor } from '../places/service';
import { rateLimit } from '../rateLimit';
import { latestRateBetween } from '../rates/service';
import { findNames, memberIds } from '../split/queries';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';
import { findPlan, findTowns } from './queries';
import type { StoredRound } from './round';
import type { Answer, Basics } from './schemas';
import { matchWishes, PLACES_LOOKED_AT } from './traits';

// The only file that reads `group_wishes`. Of another member's answer it sends
// nothing: only how many can be used, and places that the group as a whole can afford.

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
    const { members, ...answer } = input;
    const { budgetMinor, currency } = answer;
    const { rate } = await latestRateBetween(tx, currency, 'INR');
    const budgetInr = Math.floor(convertMinor(budgetMinor, currency, 'INR', rate) / 10 ** minorDigits('INR'));
    await tx
      .insert(groupWishes)
      .values({ ...answer, tripId, userId, budgetInr, agreed: members })
      .onConflictDoUpdate({
        target: [groupWishes.tripId, groupWishes.userId],
        set: { ...answer, budgetInr, agreed: members },
      });
    return loadFair(tx, userId, trip);
  });
}

export function removeAnswer(userId: string, tripId: string): Promise<FairView> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    await tx.delete(groupWishes).where(and(eq(groupWishes.tripId, tripId), eq(groupWishes.userId, userId)));
    return loadFair(tx, userId, trip);
  });
}

/**
 * Works out a new round. Only the ceiling and the wishes of the whole group
 * leave the first step, and places are looked for without holding the trip.
 */
export async function suggestPlaces(userId: string, tripId: string, visitor: Visitor): Promise<FairView> {
  // Refused before it counts against the limit.
  await readTogether(async (tx) => {
    await requireTrip(tx, userId, tripId);
    await gather(tx, tripId);
  });
  await rateLimit('group-rounds', tripId, { max: ROUNDS_A_DAY, windowSec: 24 * 60 * 60 });
  const search = await asMember(userId, tripId, 'read', (tx) => startRound(tx, tripId));
  const towns = await findTowns(search);
  const chosen = choosePlaces(towns, PLACES_LOOKED_AT);
  const matched = await matchWishes(chosen, search.wishes, visitor);
  const places = rankPlaces(chosen, matched, PLACES_SUGGESTED).map(
    ({ key, name, countryCode, countryName, admin, km, lowInr, highInr, matched, abroad }) => ({
      ...{ key, name, countryCode, countryName, admin, km: Math.round(km), lowInr, highInr, matched, abroad },
    }),
  );
  const busFares = fareOfStart(search.start);
  const round: StoredRound = { startName: search.startName, days: search.days, busFares, places };
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    await tx.update(groupPlans).set({ round }).where(eq(groupPlans.tripId, tripId));
    return loadFair(tx, userId, trip);
  });
}

/** Whose bus fare a search from here follows, if any. */
function fareOfStart(start: { countryCode: string; admin: string }) {
  const fare = busFare(start, { countryCode: start.countryCode, admin: '' });
  return fare && { state: fare.state };
}

/** The answers that may be used, or BAD_INPUT. */
async function gather(tx: Tx, tripId: string) {
  const found = await findPlan(tx, tripId);
  const { plan, start, costLevel } = found ?? {};
  if (!plan || !start || !costLevel || plan.days === null) return badInput([{ path: 'startKey', code: 'missing' }]);
  const { usable: rows } = await readAnswers(tx, tripId);
  const before = rows.filter(({ counted }) => counted);
  const fresh = rows.filter(({ counted }) => !counted);
  // Someone who answers after a round would be the only one who could have
  // changed the next one. So they count together with another, or not yet.
  // Those who were on the trip at the first round, or were counted once, are a
  // group of their own: otherwise one of them could answer then, afresh or for
  // the first time, to be the other, and see what a newcomer changes.
  const known = new Set(
    (await tx.select().from(groupCounted).where(eq(groupCounted.tripId, tripId))).map(({ userId }) => userId),
  );
  const joining = [true, false].flatMap((isKnown) => {
    const alike = fresh.filter(({ userId }) => known.has(userId) === isKnown);
    return alike.length > 1 ? alike : [];
  });
  const used = plan.counted === 0 ? rows : [...before, ...joining];
  if (used.length < ANSWERS_NEEDED) return badInput([{ path: 'answers', code: 'too_few' }]);
  return { plan, start, level: costLevel, days: plan.days, used, someoneLeft: before.length < plan.counted };
}

/**
 * Settles what the round may use and saves it. Once someone who was counted is
 * gone, the ceiling never rises above that of the last round, and its wishes
 * stay: what changes cannot then show what was theirs.
 */
async function startRound(tx: Tx, tripId: string) {
  const { plan, start, level, days, used, someoneLeft } = await gather(tx, tripId);
  const previous = someoneLeft && plan.ceilingInr !== null ? plan.ceilingInr : null;
  const caps = [plan.capInr, previous].filter((cap) => cap !== null);
  const capInr = caps.length > 0 ? Math.min(...caps) : null;
  const keptWishes = someoneLeft ? union(plan.keptWishes, plan.wishes) : plan.keptWishes;
  const ceiling = ceilingFor(Math.min(...used.map(({ budgetInr }) => budgetInr)));
  const ceilingInr = capInr === null ? ceiling : Math.min(ceiling, capInr);
  const wishes = union(keptWishes, used.flatMap((row) => row.wishes));
  const userIds = used.map(({ userId }) => userId);
  await tx
    .update(groupWishes)
    .set({ counted: true })
    .where(and(eq(groupWishes.tripId, tripId), inArray(groupWishes.userId, userIds)));
  // At the first round also those who have not answered. Later ones add only who
  // counts, so that someone who is waiting stays new.
  const old = plan.counted === 0 ? [...(await memberIds(tx, tripId))] : userIds;
  await tx.insert(groupCounted).values(old.map((userId) => ({ tripId, userId }))).onConflictDoNothing();
  await tx
    .update(groupPlans)
    .set({ counted: used.length, ceilingInr, capInr, wishes, keptWishes })
    .where(eq(groupPlans.tripId, tripId));
  return { start, level, days, ceilingInr, startName: start.name, wishes: wishes as Wish[] };
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])].sort();

/**
 * A round tells something about each answer in it, the more the fewer others
 * there are. So an answer is used only with people its owner has seen: everyone
 * listed when it was saved is still there, and whoever came since is a friend.
 * Otherwise an owner could leave one person alone with accounts of their own.
 */
async function readAnswers(tx: Tx, tripId: string) {
  const all = await tx.select().from(groupWishes).where(eq(groupWishes.tripId, tripId));
  const members = await memberIds(tx, tripId);
  const pairs = await tx
    .select({ userId: friendships.userId, friendId: friendships.friendId })
    .from(friendships)
    .where(inArray(friendships.userId, all.map(({ userId }) => userId)));
  const friends = new Set(pairs.map(({ userId, friendId }) => `${userId} ${friendId}`));
  const usable = all.filter(({ userId, agreed }) => {
    const seen = new Set(agreed);
    return (
      agreed.every((id) => members.has(id)) &&
      [...members].every((id) => id === userId || seen.has(id) || friends.has(`${userId} ${id}`))
    );
  });
  return { all, usable, members };
}

async function loadFair(tx: Tx, userId: string, trip: TripRow): Promise<FairView> {
  const found = await findPlan(tx, trip.id);
  const { all, usable, members } = await readAnswers(tx, trip.id);
  const mine = all.find((row) => row.userId === userId);
  const paused = mine !== undefined && !usable.includes(mine);
  const round = found?.plan.round;
  return {
    start: found?.start ?? null,
    days: found?.plan.days ?? null,
    mine: mine
      ? { budgetMinor: mine.budgetMinor, currency: mine.currency, wishes: mine.wishes as Wish[] }
      : null,
    group: await findGroup(tx, userId, [...members].filter((id) => id !== userId)),
    answered: usable.length,
    paused,
    waiting: mine !== undefined && !paused && !mine.counted && (found?.plan.counted ?? 0) > 0,
    // Suggestions that were made stay on the screen while answers are paused.
    round: round && all.length >= ANSWERS_NEEDED ? shownRound(round, trip, mine?.budgetInr) : null,
  };
}

/** Names, never email addresses, and whether each is a friend of the one who asks. */
async function findGroup(tx: Tx, userId: string, ids: string[]) {
  const names = await findNames(tx, ids);
  const friends = new Set(
    (await tx.select().from(friendships).where(eq(friendships.userId, userId))).map(({ friendId }) => friendId),
  );
  return [...names]
    .map(([id, name]) => ({ id, name, friend: friends.has(id) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** In the trip's currency, and with what only the person who asks may be told. */
function shownRound({ startName, days, busFares, places }: StoredRound, trip: TripRow, myInr?: number): FairRound {
  // Whole units: cents would suggest an exactness that an estimate does not have.
  const unit = 10 ** minorDigits(trip.currency);
  const money = (inr: number, round: (value: number) => number) => round(inrToMinor(inr, trip.currency, trip.inrRate) / unit) * unit;
  return {
    startName,
    days,
    busFares,
    currency: trip.currency,
    places: places.map(({ lowInr, highInr, ...place }) => ({
      ...place,
      lowMinor: money(lowInr, Math.floor),
      highMinor: money(highInr, Math.ceil),
      aboveMine: myInr !== undefined && highInr > myInr,
    })),
  };
}

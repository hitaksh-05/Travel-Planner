import { and, asc, eq, sql } from 'drizzle-orm';
import type { TripIdea, TripView, Vote } from '@/lib/domain/types';
import { findCityIds } from '../catalogue/cityIds';
import { citySummaryFields } from '../catalogue/queries';
import type { Tx } from '../db/client';
import { activities, cities, ideaVotes, tripIdeas, tripMembers, users } from '../db/schema';
import { AppError } from '../errors';
import { badInput } from '../http';
import { isId } from '../inputs';
import { appendActivity } from '../trips/activities';
import { findCatalogueActivity } from '../trips/activityQueries';
import { asMember, mutateTrip, requireTrip } from '../trips/mutate';
import { findStops, type TripRow } from '../trips/queries';
import { appendStop, requireStop } from '../trips/stops';
import { readTogether } from '../trips/view';
import { MAX_IDEAS, type IdeaUse, type NewIdea } from './schemas';

export function listIdeas(userId: string, tripId: string): Promise<TripIdea[]> {
  return readTogether(async (tx) => findIdeas(tx, await requireTrip(tx, userId, tripId), userId));
}

/** Whoever suggests something is in favour of it, until they vote otherwise. */
export function suggestIdea(userId: string, tripId: string, input: NewIdea): Promise<TripIdea[]> {
  const { cityKey, activityKey, name = null, note } = input;
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    if ((await tx.$count(tripIdeas, eq(tripIdeas.tripId, tripId))) >= MAX_IDEAS) {
      throw new AppError('LIMIT_REACHED', { max: MAX_IDEAS });
    }
    const cityId = (await findCityIds(tx, [cityKey])).get(cityKey);
    if (!cityId) return badInput([{ path: 'cityKey', code: 'unknown' }]);
    const listed = activityKey === undefined ? undefined : await findCatalogueActivity(tx, cityId, activityKey);
    if (activityKey !== undefined && !listed) return badInput([{ path: 'activityKey', code: 'unknown' }]);
    const what = listed ? { activityId: listed.activityId, name: listed.name } : { name };
    const [{ id }] = await tx
      .insert(tripIdeas)
      .values({ tripId, cityId, ...what, note, createdBy: userId })
      .returning({ id: tripIdeas.id });
    await tx.insert(ideaVotes).values({ ideaId: id, tripId, userId, inFavour: true });
    return findIdeas(tx, trip, userId);
  });
}

export function voteOnIdea(userId: string, tripId: string, ideaId: string, vote: Vote | null): Promise<TripIdea[]> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const { id } = await requireIdea(tx, tripId, ideaId);
    if (vote === null) {
      await tx.delete(ideaVotes).where(and(eq(ideaVotes.ideaId, id), eq(ideaVotes.userId, userId)));
    } else {
      const inFavour = vote === 'yes';
      await tx
        .insert(ideaVotes)
        .values({ ideaId: id, tripId, userId, inFavour })
        .onConflictDoUpdate({ target: [ideaVotes.ideaId, ideaVotes.userId], set: { inFavour } });
    }
    return findIdeas(tx, trip, userId);
  });
}

/** Viewers may remove only what they suggested themselves. */
export function removeIdea(userId: string, tripId: string, ideaId: string): Promise<TripIdea[]> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const idea = await requireIdea(tx, tripId, ideaId);
    if (!isRemovable(trip, idea.createdBy, userId)) throw new AppError('FORBIDDEN');
    await tx.delete(tripIdeas).where(eq(tripIdeas.id, idea.id));
    return findIdeas(tx, trip, userId);
  });
}

/** Moves an idea into the plan. Which ones have won is for the editors to say. */
export function addIdeaToPlan(userId: string, tripId: string, ideaId: string, input: IdeaUse): Promise<TripView> {
  const { version, confirm, nights, stopId } = input;
  return mutateTrip(userId, tripId, version, 'edit', async (tx, trip) => {
    const idea = await requireIdea(tx, tripId, ideaId);
    if (idea.name === null) {
      if (nights === undefined) return badInput([{ path: 'nights', code: 'missing' }]);
      await appendStop(tx, trip, { cityKey: idea.cityKey, nights, confirm });
    } else {
      if (stopId === undefined) return badInput([{ path: 'stopId', code: 'missing' }]);
      const stop = requireStop(await findStops(tx, tripId), stopId);
      if (stop.cityId !== idea.cityId) return badInput([{ path: 'stopId', code: 'mismatch' }]);
      // An activity that left the catalogue since is still known by its name.
      const what = idea.activityKey === null ? { name: idea.name } : { activityKey: idea.activityKey };
      await appendActivity(tx, trip, stop, { ...what, dayOffset: null, note: idea.note });
    }
    await tx.delete(tripIdeas).where(eq(tripIdeas.id, idea.id));
  });
}

const isRemovable = (trip: TripRow, createdBy: string | null, userId: string) =>
  trip.role !== 'viewer' || createdBy === userId;

/** Those that most people want come first, and then the older ones. */
async function findIdeas(tx: Tx, trip: TripRow, userId: string): Promise<TripIdea[]> {
  const inFavour = sql`count(*) filter (where ${ideaVotes.inFavour})`;
  const against = sql`count(*) filter (where not ${ideaVotes.inFavour})`;
  const rows = await tx
    .select({
      id: tripIdeas.id,
      city: citySummaryFields,
      name: tripIdeas.name,
      note: tripIdeas.note,
      createdBy: tripIdeas.createdBy,
      suggestedBy: users.name,
      yes: inFavour.mapWith(Number),
      no: against.mapWith(Number),
      own: sql<boolean | null>`bool_or(${ideaVotes.inFavour}) filter (where ${ideaVotes.userId} = ${userId})`,
    })
    .from(tripIdeas)
    .innerJoin(cities, eq(cities.id, tripIdeas.cityId))
    .leftJoin(tripMembers, and(eq(tripMembers.tripId, tripIdeas.tripId), eq(tripMembers.userId, tripIdeas.createdBy)))
    // Through the membership, so that the name of someone who has left is not shown.
    .leftJoin(users, eq(users.id, tripMembers.userId))
    .leftJoin(ideaVotes, eq(ideaVotes.ideaId, tripIdeas.id))
    .where(eq(tripIdeas.tripId, trip.id))
    .groupBy(tripIdeas.id, cities.id, users.id)
    .orderBy(sql`${against} - ${inFavour}`, asc(tripIdeas.createdAt), asc(tripIdeas.id));
  return rows.map(({ createdBy, own, ...idea }) => ({
    ...idea,
    removable: isRemovable(trip, createdBy, userId),
    vote: own === null ? null : own ? 'yes' : 'no',
  }));
}

async function requireIdea(tx: Tx, tripId: string, id: string) {
  const [idea] = isId(id)
    ? await tx
        .select({
          id: tripIdeas.id,
          cityId: tripIdeas.cityId,
          cityKey: cities.key,
          activityKey: activities.key,
          name: tripIdeas.name,
          note: tripIdeas.note,
          createdBy: tripIdeas.createdBy,
        })
        .from(tripIdeas)
        .innerJoin(cities, eq(cities.id, tripIdeas.cityId))
        .leftJoin(activities, eq(activities.id, tripIdeas.activityId))
        .where(and(eq(tripIdeas.tripId, tripId), eq(tripIdeas.id, id)))
    : [];
  if (!idea) throw new AppError('NOT_FOUND');
  return idea;
}

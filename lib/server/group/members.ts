import { and, asc, eq, gt, notExists, sql } from 'drizzle-orm';
import type { GuestRole, TripGroup } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { friendships, tripInvites, tripLeavers, tripMembers, users } from '../db/schema';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { rateLimit } from '../rateLimit';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';
import { FRIEND_ADDS_A_DAY, MAX_MEMBERS } from './schemas';

export function getGroup(userId: string, tripId: string): Promise<TripGroup> {
  return readTogether(async (tx) => findGroup(tx, await requireTrip(tx, userId, tripId)));
}

/** As the person who asked for `trip` may see it. */
export async function findGroup(tx: Tx, trip: Pick<TripRow, 'id' | 'role' | 'createdBy'>): Promise<TripGroup> {
  const members = await tx
    .select({ id: users.id, name: users.name, role: tripMembers.role })
    .from(tripMembers)
    .innerJoin(users, eq(users.id, tripMembers.userId))
    .where(eq(tripMembers.tripId, trip.id))
    .orderBy(sql`${tripMembers.role} <> 'owner'`, asc(users.name), asc(users.id));
  if (trip.role !== 'owner') return { members, invites: [], friends: [] };
  const invites = await tx
    .select({ id: tripInvites.id, role: tripInvites.role, expiresAt: tripInvites.expiresAt })
    .from(tripInvites)
    .where(and(eq(tripInvites.tripId, trip.id), gt(tripInvites.expiresAt, sql`now()`)))
    .orderBy(asc(tripInvites.createdAt), asc(tripInvites.id));
  return {
    members,
    invites: invites.map((invite) => ({ ...invite, expiresAt: invite.expiresAt.toISOString() })),
    friends: await findAbsentFriends(tx, trip),
  };
}

/** The owner's friends who could be added. */
async function findAbsentFriends(tx: Tx, trip: Pick<TripRow, 'id' | 'createdBy'>): Promise<TripGroup['friends']> {
  const rows = await tx
    .select({ id: users.id, name: users.name, leaver: tripLeavers.userId })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.friendId))
    .leftJoin(tripLeavers, and(eq(tripLeavers.tripId, trip.id), eq(tripLeavers.userId, users.id)))
    .where(
      and(
        eq(friendships.userId, trip.createdBy),
        notExists(tx.select({ one: sql`1` }).from(tripMembers).where(and(eq(tripMembers.tripId, trip.id), eq(tripMembers.userId, users.id)))),
      ),
    )
    .orderBy(asc(users.name), asc(users.id));
  return rows.map(({ id, name, leaver }) => ({ id, name, left: leaver !== null }));
}

/**
 * Puts a friend of the owner on the trip without a link: they agreed to that when
 * they became friends, and can leave. Someone who is on it keeps their role, and
 * someone who left can only be invited.
 */
export async function addFriend(
  user: { id: string; emailConfirmed: boolean },
  tripId: string,
  friendId: string,
  role: GuestRole,
): Promise<TripGroup> {
  await rateLimit('friend-add', user.id, { max: FRIEND_ADDS_A_DAY, windowSec: 86_400 });
  return asMember(user.id, tripId, 'own', async (tx, trip) => {
    if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
    if (await tx.$count(tripMembers, isMember(tripId, friendId))) return findGroup(tx, trip);
    // Locked, so that the friendship cannot be ended between here and the end.
    const [friendship] = await tx
      .select({ friendId: friendships.friendId })
      .from(friendships)
      .where(and(eq(friendships.userId, user.id), eq(friendships.friendId, friendId)))
      .for('share');
    const friend = friendship && (await tx.$count(users, and(eq(users.id, friendId), eq(users.emailVerified, true))));
    if (!friend) throw new AppError('NOT_FOUND');
    if (await tx.$count(tripLeavers, and(eq(tripLeavers.tripId, tripId), eq(tripLeavers.userId, friendId)))) {
      throw new AppError('FORBIDDEN');
    }
    if ((await tx.$count(tripMembers, eq(tripMembers.tripId, tripId))) >= MAX_MEMBERS) {
      throw new AppError('LIMIT_REACHED', { max: MAX_MEMBERS });
    }
    await tx.insert(tripMembers).values({ tripId, userId: friendId, role });
    return findGroup(tx, trip);
  });
}

/** Links for editors stop working when someone becomes a viewer, who could otherwise leave and use one. */
export function changeRole(userId: string, tripId: string, memberId: string, role: GuestRole): Promise<TripGroup> {
  return asMember(userId, tripId, 'own', async (tx, trip) => {
    const member = await requireMember(tx, tripId, memberId);
    if (member.role === 'owner') throw new AppError('FORBIDDEN');
    if (member.role !== role) {
      await tx.update(tripMembers).set({ role }).where(isMember(tripId, memberId));
      if (role === 'viewer') {
        await tx.delete(tripInvites).where(and(eq(tripInvites.tripId, tripId), eq(tripInvites.role, 'editor')));
      }
    }
    return findGroup(tx, trip);
  });
}

/**
 * For the owner, or for members who leave. What they planned stays; their votes
 * and private budget go with them. After the owner removes someone, no link that
 * exists works any more, because that person may have it.
 */
export function removeMember(userId: string, tripId: string, memberId: string): Promise<TripGroup | null> {
  return asMember(userId, tripId, 'read', async (tx, trip) => {
    const isOwner = trip.role === 'owner';
    const isSelf = memberId === userId;
    // The owner cannot leave, only delete the trip.
    if (isOwner === isSelf) throw new AppError('FORBIDDEN');
    if (isOwner) await requireMember(tx, tripId, memberId);
    await tx.delete(tripMembers).where(isMember(tripId, memberId));
    if (isSelf) {
      await tx.insert(tripLeavers).values({ tripId, userId }).onConflictDoNothing();
      return null;
    }
    await tx.delete(tripInvites).where(eq(tripInvites.tripId, tripId));
    return findGroup(tx, trip);
  });
}

const isMember = (tripId: string, userId: string) => and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId));

async function requireMember(tx: Tx, tripId: string, id: string) {
  const [member] = isId(id) ? await tx.select({ role: tripMembers.role }).from(tripMembers).where(isMember(tripId, id)) : [];
  if (!member) throw new AppError('NOT_FOUND');
  return member;
}

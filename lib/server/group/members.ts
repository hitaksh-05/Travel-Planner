import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { GuestRole, TripGroup } from '@/lib/domain/types';
import type { Tx } from '../db/client';
import { tripInvites, tripMembers, users } from '../db/schema';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { asMember, requireTrip } from '../trips/mutate';
import type { TripRow } from '../trips/queries';
import { readTogether } from '../trips/view';

export function getGroup(userId: string, tripId: string): Promise<TripGroup> {
  return readTogether(async (tx) => findGroup(tx, await requireTrip(tx, userId, tripId)));
}

/** As the person who asked for `trip` may see it. */
export async function findGroup(tx: Tx, trip: Pick<TripRow, 'id' | 'role'>): Promise<TripGroup> {
  const members = await tx
    .select({ id: users.id, name: users.name, role: tripMembers.role })
    .from(tripMembers)
    .innerJoin(users, eq(users.id, tripMembers.userId))
    .where(eq(tripMembers.tripId, trip.id))
    .orderBy(sql`${tripMembers.role} <> 'owner'`, asc(users.name), asc(users.id));
  if (trip.role !== 'owner') return { members, invites: [] };
  const invites = await tx
    .select({ id: tripInvites.id, role: tripInvites.role, expiresAt: tripInvites.expiresAt })
    .from(tripInvites)
    .where(and(eq(tripInvites.tripId, trip.id), gt(tripInvites.expiresAt, sql`now()`)))
    .orderBy(asc(tripInvites.createdAt), asc(tripInvites.id));
  return { members, invites: invites.map((invite) => ({ ...invite, expiresAt: invite.expiresAt.toISOString() })) };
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
    if (isSelf) return null;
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

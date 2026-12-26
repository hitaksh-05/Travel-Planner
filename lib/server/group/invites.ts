import { and, eq, gt, lte, sql } from 'drizzle-orm';
import type { Locale } from '@/lib/domain/locale';
import type { InvitePreview, TripGroup } from '@/lib/domain/types';
import { getDb, type Tx } from '../db/client';
import { tripInvites, tripLeavers, tripMembers, trips, users } from '../db/schema';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { reserveInviteEmail, sendLink } from '../mail/service';
import { hashSecret, newSecret } from '../secretLinks';
import { asMember } from '../trips/mutate';
import { findGroup } from './members';
import { MAX_INVITES, MAX_MEMBERS, type NewInvite } from './schemas';

const VALID_FOR = sql`interval '7 days'`;
const stillValid = gt(tripInvites.expiresAt, sql`now()`);

/** `token` is null if the link was emailed. It cannot be looked up later, because only its hash is stored. */
export async function createInvite(
  user: { id: string; emailConfirmed: boolean },
  tripId: string,
  { role, email }: NewInvite,
  network: string,
  /** Of the one who invites: that of the invited is not known. */
  locale: Locale,
): Promise<{ token: string | null; group: TripGroup }> {
  // Who is not the owner must neither learn more nor use up emails.
  await asMember(user.id, tripId, 'own', async (tx) => {
    if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
    await requireRoom(tx, tripId);
  });
  if (email) await reserveInviteEmail(user.id, email, network);

  const { token, tokenHash } = newSecret();
  const created = await asMember(user.id, tripId, 'own', async (tx, trip) => {
    await requireRoom(tx, tripId);
    const [{ id }] = await tx
      .insert(tripInvites)
      .values({ tripId, role, tokenHash, expiresAt: sql`now() + ${VALID_FOR}` })
      .returning({ id: tripInvites.id });
    return { id, group: await findGroup(tx, trip) };
  });
  if (!email) return { token, group: created.group };
  try {
    await sendLink('invite', email, '/join', { token, returnTo: null, locale });
  } catch (error) {
    // Nobody has this link, so it would only be in the way.
    await getDb().delete(tripInvites).where(eq(tripInvites.id, created.id));
    throw error;
  }
  return { token: null, group: created.group };
}

async function requireRoom(tx: Tx, tripId: string): Promise<void> {
  await tx.delete(tripInvites).where(and(eq(tripInvites.tripId, tripId), lte(tripInvites.expiresAt, sql`now()`)));
  const count = await tx.$count(tripInvites, eq(tripInvites.tripId, tripId));
  if (count >= MAX_INVITES) throw new AppError('LIMIT_REACHED', { max: MAX_INVITES });
}

/** One that is gone already is no error. */
export function withdrawInvite(userId: string, tripId: string, inviteId: string): Promise<TripGroup> {
  return asMember(userId, tripId, 'own', async (tx, trip) => {
    if (!isId(inviteId)) throw new AppError('NOT_FOUND');
    await tx.delete(tripInvites).where(and(eq(tripInvites.tripId, tripId), eq(tripInvites.id, inviteId)));
    return findGroup(tx, trip);
  });
}

/** What the link is for. LINK_INVALID for any that does not work, whatever the reason. */
export async function previewInvite(userId: string, token: string): Promise<InvitePreview> {
  const [found] = await getDb()
    .select({
      title: trips.title,
      startDate: trips.startDate,
      endDate: trips.endDate,
      ownerName: users.name,
      role: tripInvites.role,
      tripId: tripMembers.tripId,
    })
    .from(tripInvites)
    .innerJoin(trips, eq(trips.id, tripInvites.tripId))
    .innerJoin(users, eq(users.id, trips.createdBy))
    .leftJoin(tripMembers, and(eq(tripMembers.tripId, trips.id), eq(tripMembers.userId, userId)))
    .where(and(eq(tripInvites.tokenHash, hashSecret(token)), stillValid));
  if (!found) throw new AppError('LINK_INVALID');
  return found;
}

/** Someone who is on the trip already keeps their role. */
export function joinTrip(user: { id: string; emailConfirmed: boolean }, token: string): Promise<{ tripId: string }> {
  return getDb().transaction(async (tx) => {
    const works = and(eq(tripInvites.tokenHash, hashSecret(token)), stillValid);
    const [found] = await tx.select({ tripId: tripInvites.tripId }).from(tripInvites).where(works);
    if (!found) throw new AppError('LINK_INVALID');
    const { tripId } = found;
    // The trip first, as everywhere, so that two changes never wait for each other.
    await tx.select({ id: trips.id }).from(trips).where(eq(trips.id, tripId)).for('update');
    // The owner may have withdrawn it while this waited.
    const [invite] = await tx.select({ role: tripInvites.role }).from(tripInvites).where(works);
    if (!invite) throw new AppError('LINK_INVALID');
    const isMember = await tx.$count(tripMembers, and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, user.id)));
    if (isMember) return { tripId };
    if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
    if ((await tx.$count(tripMembers, eq(tripMembers.tripId, tripId))) >= MAX_MEMBERS) {
      throw new AppError('LIMIT_REACHED', { max: MAX_MEMBERS });
    }
    await tx.insert(tripMembers).values({ tripId, userId: user.id, role: invite.role });
    // Back by their own choice.
    await tx.delete(tripLeavers).where(and(eq(tripLeavers.tripId, tripId), eq(tripLeavers.userId, user.id)));
    return { tripId };
  });
}

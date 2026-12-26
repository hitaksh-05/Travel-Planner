import { and, asc, eq, gt, inArray, lte, or, sql } from 'drizzle-orm';
import type { FriendList, FriendPreview } from '@/lib/domain/types';
import { getDb, type Tx } from '../db/client';
import { friendLinks, friendships, users } from '../db/schema';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { rateLimit } from '../rateLimit';
import { hashSecret, newSecret } from '../secretLinks';
import { readTogether } from '../trips/view';
import { FRIEND_LINKS_A_DAY, MAX_FRIEND_LINKS, MAX_FRIENDS } from './schemas';

const VALID_FOR = sql`interval '7 days'`;
const stillValid = gt(friendLinks.expiresAt, sql`now()`);

type User = { id: string; emailConfirmed: boolean };

export function getFriends(userId: string): Promise<FriendList> {
  return readTogether((tx) => findFriends(tx, userId));
}

async function findFriends(tx: Tx, userId: string): Promise<FriendList> {
  const friends = await tx
    .select({ id: users.id, name: users.name })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.friendId))
    .where(eq(friendships.userId, userId))
    .orderBy(asc(users.name), asc(users.id));
  const links = await tx
    .select({ id: friendLinks.id, expiresAt: friendLinks.expiresAt })
    .from(friendLinks)
    .where(and(eq(friendLinks.userId, userId), stillValid))
    .orderBy(asc(friendLinks.createdAt), asc(friendLinks.id));
  return { friends, links: links.map(({ id, expiresAt }) => ({ id, expiresAt: expiresAt.toISOString() })) };
}

/** Lets one change at a time work on these people's friends and links. In one order, so that none waits for the other. */
async function lockPeople(tx: Tx, ids: string[]): Promise<void> {
  // `no key update` does not hold up rows that only refer to a user, such as a new trip.
  await tx.select({ id: users.id }).from(users).where(inArray(users.id, ids)).orderBy(asc(users.id)).for('no key update');
}

/** The secret cannot be looked up later, because only its hash is stored. */
export async function createFriendLink(user: User): Promise<{ token: string; list: FriendList }> {
  if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
  await rateLimit('friend-link', user.id, { max: FRIEND_LINKS_A_DAY, windowSec: 86_400 });
  const { token, tokenHash } = newSecret();
  return getDb().transaction(async (tx) => {
    await lockPeople(tx, [user.id]);
    await tx.delete(friendLinks).where(and(eq(friendLinks.userId, user.id), lte(friendLinks.expiresAt, sql`now()`)));
    if ((await tx.$count(friendLinks, eq(friendLinks.userId, user.id))) >= MAX_FRIEND_LINKS) {
      throw new AppError('LIMIT_REACHED', { max: MAX_FRIEND_LINKS });
    }
    await tx.insert(friendLinks).values({ userId: user.id, tokenHash, expiresAt: sql`now() + ${VALID_FOR}` });
    return { token, list: await findFriends(tx, user.id) };
  });
}

/** One that is gone already, or is not one's own, is no error. */
export function withdrawFriendLink(userId: string, linkId: string): Promise<FriendList> {
  return getDb().transaction(async (tx) => {
    if (isId(linkId)) await tx.delete(friendLinks).where(and(eq(friendLinks.userId, userId), eq(friendLinks.id, linkId)));
    return findFriends(tx, userId);
  });
}

/** LINK_INVALID for any link that does not work, whatever the reason. */
async function findLink(tx: Tx, token: string): Promise<{ id: string; userId: string; name: string }> {
  const [link] = await tx
    .select({ id: friendLinks.id, userId: friendLinks.userId, name: users.name })
    .from(friendLinks)
    .innerJoin(users, eq(users.id, friendLinks.userId))
    .where(and(eq(friendLinks.tokenHash, hashSecret(token)), stillValid));
  if (!link) throw new AppError('LINK_INVALID');
  return link;
}

const between = (a: string, b: string) =>
  or(and(eq(friendships.userId, a), eq(friendships.friendId, b)), and(eq(friendships.userId, b), eq(friendships.friendId, a)));

export function previewFriendLink(userId: string, token: string): Promise<FriendPreview> {
  return readTogether(async (tx) => {
    const link = await findLink(tx, token);
    if (link.userId === userId) return { name: link.name, state: 'own' };
    const isFriend = await tx.$count(friendships, between(userId, link.userId));
    return { name: link.name, state: isFriend ? 'friends' : 'open' };
  });
}

/** Uses the link up, unless the two are friends already: then it stays for whom it was made. */
export function acceptFriendLink(user: User, token: string): Promise<FriendList> {
  return getDb().transaction(async (tx) => {
    const { userId: maker } = await findLink(tx, token);
    if (maker === user.id) throw new AppError('FORBIDDEN');
    if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
    await lockPeople(tx, [user.id, maker]);
    // Someone else may have used it, or its maker withdrawn it, while this waited.
    const link = await findLink(tx, token);
    if (await tx.$count(friendships, between(user.id, maker))) return findFriends(tx, user.id);
    for (const person of [user.id, maker]) {
      if ((await tx.$count(friendships, eq(friendships.userId, person))) >= MAX_FRIENDS) {
        throw new AppError('LIMIT_REACHED', { max: MAX_FRIENDS });
      }
    }
    await tx.insert(friendships).values([
      { userId: user.id, friendId: maker },
      { userId: maker, friendId: user.id },
    ]);
    await tx.delete(friendLinks).where(eq(friendLinks.id, link.id));
    return findFriends(tx, user.id);
  });
}

/**
 * For both at once. The links of whoever removes stop working, because the other
 * may have one. Trips that both are on stay as they are.
 */
export function removeFriend(userId: string, friendId: string): Promise<FriendList> {
  return getDb().transaction(async (tx) => {
    if (isId(friendId)) {
      await lockPeople(tx, [userId, friendId]);
      const removed = await tx.delete(friendships).where(between(userId, friendId)).returning({ userId: friendships.userId });
      if (removed.length > 0) await tx.delete(friendLinks).where(eq(friendLinks.userId, userId));
    }
    return findFriends(tx, userId);
  });
}

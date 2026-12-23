import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db/client';
import { users, verifications } from '../db/schema';
import { AppError } from '../errors';
import { isUniqueViolation } from '../db/errors';

/*
 * Links that confirm an email address. Better Auth's own cannot be withdrawn,
 * so a thief's pending change of address would survive the owner's password
 * reset. These are rows in `verifications`, found by id and stored hashed:
 * identifier `confirm-email:<user id>`, value `<hash> <address>`.
 */

const VALID_FOR = sql`interval '24 hours'`;
const identifierFor = (userId: string) => `confirm-email:${userId}`;
const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');

/** A link that confirms the account's current address, or changes it to a new one. */
export async function createEmailLink(user: { id: string; email: string }, address: string): Promise<string> {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  // An earlier change may have gone to a mistyped address, whose owner must not be able to take the account.
  if (address !== user.email) await deleteLinksToOtherAddresses(user);
  await getDb()
    .insert(verifications)
    .values({
      id,
      identifier: identifierFor(user.id),
      value: `${hash(secret)} ${address}`,
      expiresAt: sql`now() + ${VALID_FOR}`,
    });
  return `${id}.${secret}`;
}

/** Makes the link's address the account's confirmed one. Following it again changes nothing. */
export async function followEmailLink(token: string): Promise<void> {
  const [id, secret = ''] = token.split('.');
  if (!z.uuid().safeParse(id).success) throw new AppError('LINK_INVALID');
  try {
    await getDb().transaction(async (tx) => {
      const [link] = await tx
        .select()
        .from(verifications)
        .where(and(eq(verifications.id, id), gt(verifications.expiresAt, sql`now()`)))
        .for('update');
      const [storedHash, address] = link?.value.split(' ') ?? [];
      const userId = link?.identifier.split(':')[1];
      if (!link || !userId || link.identifier !== identifierFor(userId) || storedHash !== hash(secret)) {
        throw new AppError('LINK_INVALID');
      }
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
      if (!user) throw new AppError('LINK_INVALID');

      await tx.update(users).set({ email: address, emailVerified: true }).where(eq(users.id, userId));
      if (user.email === address) return;
      // Whoever reads the old address's email no longer controls the account.
      await tx
        .delete(verifications)
        .where(
          and(
            or(eq(verifications.identifier, identifierFor(userId)), eq(verifications.value, userId)),
            ne(verifications.id, id),
          ),
        );
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError('EMAIL_TAKEN');
    throw error;
  }
}

/** After a new password, links asked for by someone who knew the old one stop working. */
export async function deleteResetAndChangeLinks(user: { id: string; email: string }): Promise<void> {
  await deleteLinksToOtherAddresses(user);
  // Better Auth's reset links have the user's id as their value.
  await getDb().delete(verifications).where(eq(verifications.value, user.id));
}

async function deleteLinksToOtherAddresses(user: { id: string; email: string }): Promise<void> {
  await getDb()
    .delete(verifications)
    .where(
      and(
        eq(verifications.identifier, identifierFor(user.id)),
        ne(sql`split_part(${verifications.value}, ' ', 2)`, user.email),
      ),
    );
}

/** For when the account is deleted. */
export function allLinksOf(userId: string) {
  return or(eq(verifications.identifier, identifierFor(userId)), eq(verifications.value, userId));
}

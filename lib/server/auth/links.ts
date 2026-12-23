import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, type Db } from '../db/client';
import { accounts, users, verifications } from '../db/schema';
import { AppError } from '../errors';
import { describeError, logger } from '../logger';
import { isUniqueViolation } from '../db/errors';

/*
 * Links that confirm an email address. Better Auth's own cannot be withdrawn,
 * so a thief's pending change of address would survive the owner's password
 * reset. These are rows in `verifications`, found by id and stored hashed:
 * identifier `confirm-email:<user id>`, value `<hash> <address> <password>`.
 * The last part, only in links that change the address, is a hash of the stored
 * password hash. Such a link stops working the moment the password changes.
 */

const VALID_FOR = sql`interval '24 hours'`;
/** The database, or a transaction in it. */
type Queries = Pick<Db, 'insert' | 'delete'>;

const identifierFor = (userId: string) => `confirm-email:${userId}`;
const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');

/** A link that confirms the account's current address. */
export async function createConfirmLink(user: { id: string; email: string }): Promise<string> {
  return insertLink(getDb(), user.id, user.email, '');
}

/** A link that changes the address. It replaces earlier ones. */
export async function createChangeLink(
  user: { id: string; email: string },
  address: string,
  passwordHash: string,
): Promise<string> {
  return getDb().transaction(async (tx) => {
    // An earlier change may have gone to a mistyped address, whose owner must not be able to take the account.
    await deleteChangeLinks(tx, user);
    return insertLink(tx, user.id, address, hash(passwordHash));
  });
}

async function insertLink(db: Queries, userId: string, address: string, password: string): Promise<string> {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  await db.insert(verifications).values({
    id,
    identifier: identifierFor(userId),
    value: `${hash(secret)} ${address} ${password}`,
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
      const [storedHash, address, password] = link?.value.split(' ') ?? [];
      const userId = link?.identifier.split(':')[1];
      if (!link || !userId || link.identifier !== identifierFor(userId) || storedHash !== hash(secret)) {
        throw new AppError('LINK_INVALID');
      }
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
      if (!user) throw new AppError('LINK_INVALID');
      if (user.email !== address) {
        const [account] = await tx
          .select({ hash: accounts.password })
          .from(accounts)
          .where(and(eq(accounts.userId, userId), eq(accounts.providerId, 'credential')));
        if (!account?.hash || password !== hash(account.hash)) throw new AppError('LINK_INVALID');
      }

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

/**
 * After a new password: earlier reset links stop working, and dead change links
 * are cleared away. A failure is only logged, because the password is stored
 * already and any reset link left over reaches nobody but the account's owner.
 */
export async function clearLinks(user: { id: string; email: string }): Promise<void> {
  try {
    // Better Auth's reset links have the user's id as their value.
    await getDb().delete(verifications).where(eq(verifications.value, user.id));
    await deleteChangeLinks(getDb(), user);
  } catch (error) {
    logger.error('links_not_cleared', { error: describeError(error) });
  }
}

async function deleteChangeLinks(db: Queries, user: { id: string; email: string }): Promise<void> {
  await db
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

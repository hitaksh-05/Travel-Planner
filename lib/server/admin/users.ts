import { and, asc, desc, eq } from 'drizzle-orm';
import type { AdminUser, Page } from '@/lib/domain/types';
import { getDb } from '../db/client';
import { users } from '../db/schema';
import { AppError } from '../errors';
import { isId } from '../inputs';
import { loadPage } from './paging';
import type { Role } from './schemas';

const isPerson = eq(users.isSystem, false);
const userFields = {
  id: users.id,
  name: users.name,
  email: users.email,
  emailConfirmed: users.emailVerified,
  role: users.role,
  createdAt: users.createdAt,
};
const toView = ({ createdAt, ...user }: Omit<AdminUser, 'createdAt'> & { createdAt: Date }): AdminUser => ({
  ...user,
  createdAt: createdAt.toISOString(),
});

/** Newest first. */
export function listUsers(page = 1): Promise<Page<AdminUser>> {
  const db = getDb();
  return loadPage(
    page,
    () => db.$count(users, isPerson),
    async ({ limit, offset }) => {
      const rows = await db
        .select(userFields)
        .from(users)
        .where(isPerson)
        .orderBy(desc(users.createdAt), asc(users.id))
        .limit(limit)
        .offset(offset);
      return rows.map(toView);
    },
  );
}

/**
 * Changes someone's role. Nobody can remove their own, and changes happen one
 * at a time by someone who is still an admin, so there is always one left.
 */
export function changeRole(adminId: string, userId: string, role: Role): Promise<AdminUser> {
  return getDb().transaction(async (tx) => {
    // Someone demoted while this waited for the lock is not among them any more.
    const admins = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .orderBy(asc(users.id))
      .for('no key update');
    if (!admins.some(({ id }) => id === adminId)) throw new AppError('FORBIDDEN');

    const [user] = isId(userId)
      ? await tx.select(userFields).from(users).where(and(eq(users.id, userId), isPerson)).for('no key update')
      : [];
    if (!user) throw new AppError('NOT_FOUND');
    if (user.id === adminId && role !== 'admin') throw new AppError('FORBIDDEN');
    // As for the first admin: an address nobody has confirmed may be mistyped.
    if (role === 'admin' && !user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
    await tx.update(users).set({ role }).where(eq(users.id, user.id));
    return toView({ ...user, role });
  });
}

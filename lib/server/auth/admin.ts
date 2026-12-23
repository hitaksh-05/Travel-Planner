import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { users } from '../db/schema';

/** Makes an existing, confirmed account an admin. */
export async function makeAdmin(db: Db, email: string): Promise<void> {
  const address = email.trim().toLowerCase();
  const [promoted] = await db
    .update(users)
    .set({ role: 'admin' })
    .where(and(eq(users.email, address), eq(users.emailVerified, true)))
    .returning({ id: users.id });
  if (promoted) return;
  const exists = (await db.$count(users, eq(users.email, address))) > 0;
  throw new Error(
    exists
      ? `${address} has not confirmed its email address yet. Follow the link in the confirmation email first.`
      : `There is no account for ${address}. Sign up on the site first.`,
  );
}

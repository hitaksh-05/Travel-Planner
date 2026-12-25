import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { addDays, todayLocal } from '@/lib/domain/dates';
import { loadCatalogue } from '@/lib/server/catalogue/load';
import { loadTownFile } from '@/lib/server/catalogue/towns';
import { createDb, type Db } from '@/lib/server/db/client';
import { accounts, expenses, users } from '@/lib/server/db/schema';
import { addRoute, loadDemoTrip } from '@/lib/server/sharing/demoTrip';
import { insertTrip } from '@/lib/server/trips/queries';

// Example people and a trip for a developer's own computer. Anyone can read this
// password, so these accounts must never exist anywhere else.
const PASSWORD = 'local-only-password';
const PEOPLE = [
  { name: 'Ada Admin', email: 'admin@example.test', role: 'admin' },
  { name: 'Theo Traveller', email: 'traveller@example.test', role: 'user' },
] as const;
const TRIP_TOKEN = '00000000-0000-4000-8000-000000000002';

/** Refuses anything but a development database on this computer. */
function localDatabaseUrl(): string {
  if (process.env.NODE_ENV === 'production') throw new Error('Example data is never loaded in production.');
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error('Missing environment variable: DIRECT_URL. See .env.example.');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Example data is only loaded into a database on this computer.');
  }
  return url;
}

/** Safe to repeat: people and trips that exist stay as they are. */
async function seed(db: Db): Promise<void> {
  await loadCatalogue(db);
  await loadTownFile(db);
  await loadDemoTrip(db);
  const password = await hashPassword(PASSWORD);
  await db.transaction(async (tx) => {
    for (const person of PEOPLE) {
      const [added] = await tx
        .insert(users)
        .values({ ...person, emailVerified: true })
        .onConflictDoNothing()
        .returning({ id: users.id });
      if (added) {
        await tx.insert(accounts).values({ userId: added.id, accountId: added.id, providerId: 'credential', password });
      }
    }

    const [traveller] = await tx.select().from(users).where(eq(users.email, PEOPLE[1].email));
    const startDate = addDays(todayLocal(), 30);
    const { id, isNew } = await insertTrip(tx, {
      createdBy: traveller.id,
      clientToken: TRIP_TOKEN,
      title: 'Paris and London',
      note: 'Book the train early.',
      startDate,
      endDate: addDays(startDate, 7),
      travellers: 2,
      targetMinor: 30_000_000,
    });
    if (!isNew) return;
    await addRoute(tx, id, [
      {
        cityKey: 'paris',
        nights: 3,
        activities: [
          { key: 'act-paris-1', dayOffset: 1, startTime: '10:00' },
          { key: 'act-paris-4', dayOffset: null, startTime: null },
        ],
      },
      { cityKey: 'london', nights: 2, activities: [{ key: 'act-london-1', dayOffset: 1, startTime: '09:30' }] },
    ]);
    await tx.insert(expenses).values({ tripId: id, title: 'Train', category: 'transport', amountMinor: 2_400_000 });
  });
}

async function main(): Promise<void> {
  const db = createDb(localDatabaseUrl(), 1);
  try {
    await seed(db);
    console.log(`Log in as ${PEOPLE.map(({ email }) => email).join(' or ')} with the password ${PASSWORD}.`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

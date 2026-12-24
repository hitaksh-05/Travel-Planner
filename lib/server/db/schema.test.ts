import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDb } from '../testing';
import { createDb, type Db } from './client';
import { migrateDatabase } from './migrate';
import { cities, expenses, plannedActivities, stops, tripMembers, trips, users } from './schema';

let db: Db;
let reset: () => Promise<void>;
let userId: string;
let cityId: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  [{ id: userId }] = await db.insert(users).values({ name: 'A', email: 'a@example.test' }).returning();
  [{ id: cityId }] = await db.select().from(cities).where(eq(cities.key, 'rome'));
});

async function addTrip(values: Partial<typeof trips.$inferInsert> = {}): Promise<string> {
  const [trip] = await db
    .insert(trips)
    .values({
      createdBy: userId,
      clientToken: randomUUID(),
      title: 'Trip',
      startDate: '2027-03-01',
      endDate: '2027-03-10',
      ...values,
    })
    .returning();
  return trip.id;
}

/** The PostgreSQL error code of a refused statement. */
async function refusal(work: Promise<unknown>): Promise<string | undefined> {
  const error = await work.then(
    () => undefined,
    (e: Error) => e,
  );
  return (error?.cause as { code?: string } | undefined)?.code;
}
const CHECK = '23514';
const UNIQUE = '23505';
const IN_USE = ['23001', '23503'];

describe('schema', () => {
  it('keeps everything, including the migration history, out of public', async () => {
    const { rows } = await db.execute(sql`
      select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname <> 'app'
      union all
      select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'`);
    expect(rows).toEqual([]);
    const history = await db.execute(sql`select count(*)::int as count from app.__migrations`);
    expect(history.rows[0].count).toBeGreaterThan(0);
  });

  it('can be migrated by several releases at once', async () => {
    const url = process.env.DATABASE_URL!;
    await expect(Promise.all([migrateDatabase(url), migrateDatabase(url)])).resolves.toBeDefined();
  });

  it('moves extensions that are already installed elsewhere, as Supabase may have done', async () => {
    const name = 'globetrotter_extension_test';
    const url = new URL(process.env.DATABASE_URL!);
    url.pathname = name;
    await db.execute(sql.raw(`drop database if exists ${name}`));
    await db.execute(sql.raw(`create database ${name}`));
    const other = createDb(url.href, 1);
    try {
      await other.execute(sql`create schema extensions`);
      await other.execute(sql`create extension unaccent with schema extensions`);
      await other.execute(sql`create extension pg_trgm with schema extensions`);
      await migrateDatabase(url.href);
      const { rows } = await other.execute(sql`select app.unaccent('Málaga') as plain`);
      expect(rows).toEqual([{ plain: 'Malaga' }]);
    } finally {
      await other.$client.end();
      await db.execute(sql.raw(`drop database ${name}`));
    }
  });

  it('updates a database that has data, changing none of it', async () => {
    const name = 'globetrotter_upgrade_test';
    const url = new URL(process.env.DATABASE_URL!);
    url.pathname = name;
    await db.execute(sql.raw(`drop database if exists ${name}`));
    await db.execute(sql.raw(`create database ${name}`));
    const old = createDb(url.href, 1);
    const migrationsFolder = mkdtempSync(path.join(tmpdir(), 'migrations-'));
    try {
      // The first release: only its migration, and rows as it wrote them.
      cpSync(path.join(import.meta.dirname, 'migrations'), migrationsFolder, { recursive: true });
      const journalFile = path.join(migrationsFolder, 'meta/_journal.json');
      const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
      writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));
      await migrate(old, { migrationsFolder, migrationsSchema: 'app', migrationsTable: '__migrations' });
      await old.execute(sql`insert into app.users (name, email, role) values ('A', 'a@example.test', 'admin')`);
      await old.execute(sql`
        insert into app.cities
          (key, name, country_name, country_code, region, lat, lng, description, cost_level, daily_cost_inr)
        values ('rome', 'Rome', 'Italy', 'IT', 'Europe', 41.9, 12.5, 'Old', 'moderate', 1)`);
      const read = async () => [
        ...(await old.execute(sql`select to_jsonb(u) as row from app.users u`)).rows,
        ...(await old.execute(sql`select to_jsonb(c) as row from app.cities c`)).rows,
      ].map(({ row }) => row as object);
      const before = await read();

      await migrateDatabase(url.href);
      expect(await read()).toEqual([
        { ...before[0], is_system: false },
        {
          ...before[1], admin_edited_at: null, geoname_id: null, time_zone: null, admin: '', population: 0,
          search: '\nrome\n\n\titaly\n',
        },
      ]);
    } finally {
      rmSync(migrationsFolder, { recursive: true });
      await old.$client.end();
      await db.execute(sql.raw(`drop database ${name}`));
    }
  });

  it('indexes every link', async () => {
    const { rows } = await db.execute(sql`
      select c.conrelid::regclass::text || '.' || a.attname as missing
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.connamespace = 'app'::regnamespace
        and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`);
    expect(rows).toEqual([]);
  });

  it('refuses impossible trips', async () => {
    expect(await refusal(addTrip({ endDate: '2027-02-28' }))).toBe(CHECK);
    expect(await refusal(addTrip({ endDate: '2028-03-01' }))).toBe(CHECK); // 366 nights
    expect(await refusal(addTrip({ travellers: 0 }))).toBe(CHECK);
    expect(await refusal(addTrip({ travellers: 51 }))).toBe(CHECK);
    expect(await refusal(addTrip({ targetMinor: -1 }))).toBe(CHECK);
    expect(await refusal(addTrip({ inrRate: 0 }))).toBe(CHECK);
    expect(await refusal(addTrip({ inrRate: NaN }))).toBe(CHECK);
    expect(await refusal(addTrip({ isPublic: true }))).toBe(CHECK); // no share key
    await addTrip({ endDate: '2027-03-01', targetMinor: 10 ** 12 }); // one-day trip
  });

  it('returns dates and large amounts unchanged', async () => {
    const id = await addTrip({ targetMinor: 10 ** 12 });
    const [trip] = await db.select().from(trips).where(eq(trips.id, id));
    expect(trip).toMatchObject({ startDate: '2027-03-01', endDate: '2027-03-10', targetMinor: 10 ** 12, inrRate: 1 });
  });

  it('allows one trip per client token, one trip per share key and one owner', async () => {
    const clientToken = randomUUID();
    const tripId = await addTrip({ clientToken, shareKey: 'k' });
    expect(await refusal(addTrip({ clientToken }))).toBe(UNIQUE);
    expect(await refusal(addTrip({ shareKey: 'k' }))).toBe(UNIQUE);

    const [other] = await db.insert(users).values({ name: 'B', email: 'b@example.test' }).returning();
    await db.insert(tripMembers).values({ tripId, userId, role: 'owner' });
    expect(await refusal(db.insert(tripMembers).values({ tripId, userId: other.id, role: 'owner' }))).toBe(UNIQUE);
    await db.insert(tripMembers).values({ tripId, userId: other.id, role: 'editor' });
  });

  it('lets stops swap places inside a transaction but not share one', async () => {
    const tripId = await addTrip();
    const [a, b] = await db
      .insert(stops)
      .values([
        { tripId, cityId, position: 0, nights: 1 },
        { tripId, cityId, position: 1, nights: 0 },
      ])
      .returning();
    await db.transaction(async (tx) => {
      await tx.update(stops).set({ position: 1 }).where(eq(stops.id, a.id));
      await tx.update(stops).set({ position: 0 }).where(eq(stops.id, b.id));
    });
    const duplicate = db.insert(stops).values({ tripId, cityId, position: 0, nights: 1 });
    expect(await refusal(duplicate)).toBe(UNIQUE);
    expect(await refusal(db.insert(stops).values({ tripId, cityId, position: 2, nights: 366 }))).toBe(CHECK);
  });

  it('refuses negative amounts and offsets, and malformed times', async () => {
    const tripId = await addTrip();
    const [stop] = await db.insert(stops).values({ tripId, cityId, position: 0, nights: 1 }).returning();
    const add = (values: Partial<typeof plannedActivities.$inferInsert>) =>
      db.insert(plannedActivities).values({ stopId: stop.id, name: 'Walk', position: 0, ...values });
    expect(await refusal(add({ costMinor: -1 }))).toBe(CHECK);
    expect(await refusal(add({ dayOffset: -1 }))).toBe(CHECK);
    expect(await refusal(add({ startTime: '24:00' }))).toBe(CHECK);
    await add({ startTime: '09:30', costMinor: 10 ** 12 });
    const expense = { tripId, title: 'Taxi', category: 'transport' as const };
    expect(await refusal(db.insert(expenses).values({ ...expense, amountMinor: -1 }))).toBe(CHECK);
  });

  it('removes a deleted user’s trips and everything in them, but keeps a city that is in use', async () => {
    const tripId = await addTrip();
    await db.insert(tripMembers).values({ tripId, userId, role: 'owner' });
    const [stop] = await db.insert(stops).values({ tripId, cityId, position: 0, nights: 1 }).returning();
    await db.insert(plannedActivities).values({ stopId: stop.id, name: 'Walk', position: 0 });
    await db.insert(expenses).values({ tripId, title: 'Taxi', category: 'transport', amountMinor: 1 });

    expect(IN_USE).toContain(await refusal(db.delete(cities).where(eq(cities.id, cityId))));
    await db.delete(users).where(eq(users.id, userId));
    for (const table of [trips, tripMembers, stops, plannedActivities, expenses]) {
      expect(await db.$count(table)).toBe(0);
    }
  });
});

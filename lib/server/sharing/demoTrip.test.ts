import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as authRoute } from '@/app/api/auth/[...all]/route';
import { DEMO_SHARE_KEY } from '@/lib/data/demoTrip';
import { addDays, todayLocal } from '@/lib/domain/dates';
import { makeAdmin } from '../auth/admin';
import type { Db } from '../db/client';
import { accounts, activities, cities, sessions, stops, trips, users, verifications } from '../db/schema';
import type { Mail } from '../mail/mailer';
import { callRoute, testDb } from '../testing';
import { loadDemoTrip } from './demoTrip';
import { getSharedTrip } from './service';

let db: Db;
let mail: Mail[];
let reset: () => Promise<void>;
beforeAll(async () => {
  ({ db, mail, reset } = await testDb());
});
beforeEach(() => reset());

const findOwner = async () => (await db.select().from(users).where(eq(users.isSystem, true)))[0];

describe('the demo trip', () => {
  it('is a shared trip with cities, activities and a total', async () => {
    await loadDemoTrip(db);
    const trip = await getSharedTrip(DEMO_SHARE_KEY);
    expect(trip).toMatchObject({ ownerName: 'GlobeTrotter', travellers: 2, currency: 'INR' });
    expect(trip.stops.map(({ city, activities }) => [city.key, activities.length])).toEqual([
      ['rome', 3],
      ['florence', 2],
      ['venice', 1],
    ]);
    expect(trip.stops.at(-1)!.departure).toBe(trip.endDate);
    expect(trip.totalMinor).toBeGreaterThan(0);
  });

  it('stays one trip when loaded again, moved ahead', async () => {
    await loadDemoTrip(db);
    const before = await getSharedTrip(DEMO_SHARE_KEY);
    await db.update(trips).set({ startDate: '2020-01-01', endDate: '2020-01-08' });
    await loadDemoTrip(db);
    expect(await getSharedTrip(DEMO_SHARE_KEY)).toEqual(before);
    expect(before.startDate).toBe(addDays(todayLocal(new Date(), 'UTC'), 60));
    expect([await db.$count(users), await db.$count(trips), await db.$count(stops)]).toEqual([1, 1, 3]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['city', () => db.update(cities).set({ key: 'gone' }).where(eq(cities.key, 'venice'))],
    // As after an admin deleted a city and made it again.
    ['activity', () => db.delete(activities).where(eq(activities.key, 'act-venice-1'))],
  ])('is left out, without stopping a release, when a %s it needs is missing', async (_, remove) => {
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await remove();
    await loadDemoTrip(db);
    expect([await db.$count(trips), await db.$count(users)]).toEqual([0, 0]);
    expect(warnings.mock.calls.flat().join()).toContain('demo_trip_skipped');
    warnings.mockRestore();
  });
});

describe('its owner', () => {
  const post = (action: string, body: object) =>
    callRoute(authRoute, { params: { all: action.split('/') as never }, body });

  it('cannot log in by any route, nor be reset, taken over or made admin', async () => {
    await loadDemoTrip(db);
    const owner = await findOwner();
    const { email } = owner;
    const password = 'correct horse 1';
    const tries = [
      await post('sign-in/email', { email, password }),
      await post('sign-in/email', { email, password: ' ' }),
      await post('request-password-reset', { email }),
      await post('sign-up/email', { name: 'X', email, password }),
    ];
    // Not an address, so refused before anything is looked up.
    for (const { status, json } of tries) {
      expect([status, json.error.details.issues[0].path]).toEqual([400, 'email']);
    }
    await expect(makeAdmin(db, email)).rejects.toThrow('has not confirmed');
    expect(await findOwner()).toEqual(owner);
    for (const table of [accounts, sessions, verifications]) expect(await db.$count(table)).toBe(0);
    expect(mail).toEqual([]);
  });

  it('can be given neither an address nor a role, not even in the database', async () => {
    await loadDemoTrip(db);
    for (const change of [{ email: 'a@example.test' }, { role: 'admin' as const }]) {
      await expect(db.update(users).set(change).where(eq(users.isSystem, true))).rejects.toMatchObject({
        cause: { constraint: 'users_system' },
      });
    }
  });
});

describe('defect 11: example people', () => {
  const root = path.resolve(import.meta.dirname, '../../..');
  const seed = (env: Record<string, string>) =>
    spawnSync(path.join(root, 'node_modules/.bin/tsx'), ['scripts/seedDev.ts'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, ...env } as NodeJS.ProcessEnv,
    });

  it.each([
    ['in production', { NODE_ENV: 'production' }, /never loaded in production/],
    ['into a database elsewhere', { NODE_ENV: 'development', DIRECT_URL: 'postgresql://u:p@db.example.test/app' }, /only loaded into a database on this computer/],
  ])('are never added %s', async (_, env, message) => {
    const before = await db.select().from(cities).orderBy(cities.key);
    const { status, stderr } = seed(env);
    expect(status).toBe(1);
    expect(stderr).toMatch(message);
    expect(await db.$count(users)).toBe(0);
    expect(await db.$count(trips)).toBe(0);
    expect(await db.select().from(cities).orderBy(cities.key)).toEqual(before);
  });

  it('are added on a developer’s computer, once, and can log in', async () => {
    for (let run = 0; run < 2; run++) {
      const { status, stderr, stdout } = seed({ NODE_ENV: 'development' });
      expect([status, stderr]).toEqual([0, '']);
      expect(stdout).toContain('traveller@example.test');
    }
    expect([await db.$count(users), await db.$count(trips)]).toEqual([3, 2]);
    const { status, json } = await callRoute(authRoute, {
      params: { all: 'sign-in/email' },
      body: { email: 'admin@example.test', password: 'local-only-password' },
    });
    expect([status, json.me?.role]).toEqual([200, 'admin']);
  }, 120_000); // the first run loads all towns

  it('cannot be added by a web request: nothing the site serves can reach a script or a load', () => {
    const files = ['app', 'components', 'lib', 'instrumentation.ts', 'proxy.ts'].flatMap((entry) =>
      entry.includes('.')
        ? [entry]
        : readdirSync(path.join(root, entry), { recursive: true, encoding: 'utf8' }).map((file) => path.join(entry, file)),
    );
    const served = files.filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$|testing\.ts$/.test(file));
    expect(served.length).toBeGreaterThan(100);
    const loads = /seedDev|scripts\/|catalogue\/(load|towns)|loadCatalogue|loadTown|loadDemoTrip|ensureDatabaseSeeded/;
    const allowed = ['lib/server/catalogue/load.ts', 'lib/server/catalogue/towns.ts', 'lib/server/sharing/demoTrip.ts'];
    const reaching = served.filter((file) => loads.test(readFileSync(path.join(root, file), 'utf8')));
    expect(reaching.sort()).toEqual(allowed);
  });
});

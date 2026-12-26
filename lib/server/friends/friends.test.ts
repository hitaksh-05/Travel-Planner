import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DELETE as unfriend } from '@/app/api/v1/friends/[userId]/route';
import { POST as accept } from '@/app/api/v1/friends/accept/route';
import { DELETE as withdraw } from '@/app/api/v1/friends/links/[linkId]/route';
import { POST as createLink } from '@/app/api/v1/friends/links/route';
import { POST as preview } from '@/app/api/v1/friends/preview/route';
import { GET } from '@/app/api/v1/friends/route';
import type { FriendList } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { friendLinks, friendships, users } from '../db/schema';
import { callRoute, testDb } from '../testing';
import { MAX_FRIEND_LINKS, MAX_FRIENDS } from './schemas';

let db: Db;
let reset: () => Promise<void>;
beforeAll(async () => ({ db, reset } = await testDb()));

let ana: string;
let ben: string;
let cat: string;
beforeEach(async () => {
  await reset();
  [ana, ben, cat] = await people('Ana', 'Ben', 'Cat');
});

async function people(...names: string[]): Promise<string[]> {
  const rows = await db
    .insert(users)
    .values(names.map((name, i) => ({ name, email: `${name}-${i}@example.test`, emailVerified: true })))
    .returning();
  return rows.map(({ id }) => id);
}

const list = async (user: string): Promise<FriendList> => (await callRoute(GET, { user })).json;
const create = (user: string) => callRoute(createLink, { user, method: 'POST' });
const tokenOf = async (user: string): Promise<string> => (await create(user)).json.token;
const see = (user: string, token: string) => callRoute(preview, { user, body: { token } });
const take = (user: string, token: string) => callRoute(accept, { user, body: { token } });
const remove = (user: string, userId: string) => callRoute(unfriend, { user, method: 'DELETE', params: { userId } });
const befriend = async (a: string, b: string) => expect((await take(b, await tokenOf(a))).status).toBe(200);
const namesOf = async (user: string) => (await list(user)).friends.map(({ name }) => name);
const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];

describe('friend links', () => {
  it('make two people friends of each other, only when the other agrees, and only once', async () => {
    const token = await tokenOf(ana);
    expect((await see(ben, token)).json).toEqual({ name: 'Ana', state: 'open' });
    expect(await namesOf(ana)).toEqual([]);
    expect((await take(ben, token)).status).toBe(200);
    expect(await namesOf(ana)).toEqual(['Ben']);
    expect(await namesOf(ben)).toEqual(['Ana']);
    expect(errorOf(await take(cat, token))).toEqual([400, 'LINK_INVALID']);
    expect(errorOf(await see(cat, token))).toEqual([400, 'LINK_INVALID']);
    expect(await namesOf(ana)).toEqual(['Ben']);
  });

  it('are stored only hashed, and never tell an email address', async () => {
    const token = await tokenOf(ana);
    expect(JSON.stringify(await db.select().from(friendLinks))).not.toContain(token);
    await take(ben, token);
    const seen = [await list(ana), await list(ben), (await see(cat, await tokenOf(ana))).json];
    expect(JSON.stringify(seen)).not.toContain('@');
  });

  it('stop working after 7 days and when withdrawn', async () => {
    const old = await tokenOf(ana);
    expect(Date.parse((await list(ana)).links[0].expiresAt) - Date.now()).toBeGreaterThan(6.9 * 24 * 60 * 60 * 1000);
    await db.update(friendLinks).set({ expiresAt: sql`now() - interval '1 second'` });
    expect(errorOf(await take(ben, old))).toEqual([400, 'LINK_INVALID']);
    expect((await list(ana)).links).toEqual([]);

    const token = await tokenOf(ana);
    const [{ id: linkId }] = (await list(ana)).links;
    // Someone else cannot withdraw it.
    await callRoute(withdraw, { user: ben, method: 'DELETE', params: { linkId } });
    expect((await list(ana)).links).toHaveLength(1);
    const after = await callRoute(withdraw, { user: ana, method: 'DELETE', params: { linkId } });
    expect(after.json.links).toEqual([]);
    expect(errorOf(await take(ben, token))).toEqual([400, 'LINK_INVALID']);
  });

  it('cannot be used by their maker, and stay for the friend when a friend opens one again', async () => {
    await befriend(ana, ben);
    const token = await tokenOf(ana);
    expect((await see(ana, token)).json.state).toBe('own');
    expect(errorOf(await take(ana, token))).toEqual([403, 'FORBIDDEN']);
    expect((await see(ben, token)).json.state).toBe('friends');
    expect((await take(ben, token)).status).toBe(200);
    expect((await take(cat, token)).status).toBe(200);
    expect(await namesOf(ana)).toEqual(['Ben', 'Cat']);
  });

  it('need a login and a confirmed address, to make one and to use one', async () => {
    const token = await tokenOf(ana);
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ben));
    expect(errorOf(await create(ben))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect(errorOf(await take(ben, token))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect((await callRoute(createLink, { method: 'POST' })).status).toBe(401);
    expect((await callRoute(GET, {})).status).toBe(401);
    expect((await callRoute(accept, { body: { token } })).status).toBe(401);
    expect((await callRoute(preview, { body: { token } })).status).toBe(401);
    expect(await namesOf(ana)).toEqual([]);
  });

  it('are limited in number, also per day, and so are friends', async () => {
    for (let i = 0; i < MAX_FRIEND_LINKS; i++) expect((await create(ana)).status).toBe(200);
    expect(errorOf(await create(ana))).toEqual([409, 'LIMIT_REACHED']);
    await db.delete(friendLinks);
    for (let i = 0; i < MAX_FRIEND_LINKS - 1; i++) await create(ana);
    await db.delete(friendLinks);
    expect(errorOf(await create(ana))).toEqual([429, 'RATE_LIMITED']);

    const token = await tokenOf(ben);
    const many = await people(...Array.from({ length: MAX_FRIENDS }, (_, i) => `f${i}`));
    await db.insert(friendships).values(many.map((friendId) => ({ userId: cat, friendId })));
    expect(errorOf(await take(cat, token))).toEqual([409, 'LIMIT_REACHED']);
    // And the other way round: the maker's list is full.
    expect(errorOf(await take(ben, await tokenOf(cat)))).toEqual([409, 'LIMIT_REACHED']);
    expect(await namesOf(ben)).toEqual([]);
  });
});

describe('removing a friend', () => {
  it('removes both, and withdraws the links of the one who removed', async () => {
    await befriend(ana, ben);
    await befriend(ana, cat);
    const mine = await tokenOf(ana);
    const theirs = await tokenOf(ben);
    expect((await remove(ana, ben)).json.friends.map(({ name }: { name: string }) => name)).toEqual(['Cat']);
    expect(await namesOf(ben)).toEqual([]);
    expect(errorOf(await take(ben, mine))).toEqual([400, 'LINK_INVALID']);
    // The other's own link is theirs: using it is the remover's choice.
    expect((await see(ana, theirs)).json.state).toBe('open');
  });

  it('is no error for someone who is no friend, and touches nobody else', async () => {
    await befriend(ben, cat);
    const token = await tokenOf(ana);
    for (const other of [ben, 'nonsense', '6a6fb1f4-9d1c-4f0a-9d53-0d5bb0f0f0f0']) expect((await remove(ana, other)).status).toBe(200);
    expect(await namesOf(ben)).toEqual(['Cat']);
    expect((await list(ana)).links).toHaveLength(1);
    expect((await take(ben, token)).status).toBe(200);
  });
});

it('a deleted account leaves no friendship and no link', async () => {
  await befriend(ana, ben);
  const token = await tokenOf(ana);
  await db.delete(users).where(eq(users.id, ana));
  expect(await namesOf(ben)).toEqual([]);
  expect(await db.select().from(friendships)).toEqual([]);
  expect(errorOf(await take(cat, token))).toEqual([400, 'LINK_INVALID']);
});

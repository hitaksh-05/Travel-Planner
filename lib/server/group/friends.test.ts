import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TripGroup } from '@/lib/domain/types';
import type { Db } from '../db/client';
import { friendships, tripMembers, users } from '../db/schema';
import { testDb } from '../testing';
import { groupTrip, tripApi } from '../trips/testTrips';
import { MAX_MEMBERS } from './schemas';

let db: Db;
let reset: () => Promise<void>;
beforeAll(async () => ({ db, reset } = await testDb()));

let as: Awaited<ReturnType<typeof groupTrip>>['as'];
let ids: Awaited<ReturnType<typeof groupTrip>>['ids'];
let id: string;
beforeEach(async () => {
  await reset();
  const group = await groupTrip(db);
  ({ as, ids } = group);
  id = group.trip.id;
});

const befriend = (a: string, b: string) =>
  db.insert(friendships).values([{ userId: a, friendId: b }, { userId: b, friendId: a }]);
const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const group = async (who = as.owner): Promise<TripGroup> => (await who.members(id)).json;
const roleOf = async (userId: string) =>
  (await group()).members.find((member) => member.id === userId)?.role;

describe('adding a friend to a trip', () => {
  it.each(['editor', 'viewer'])('is one step for the owner, as %s', async (role) => {
    await befriend(ids.owner, ids.stranger);
    expect((await group()).friends).toEqual([{ id: ids.stranger, name: 'stranger', left: false }]);
    const added: TripGroup = (await as.owner.addFriend(id, ids.stranger, role)).json;
    expect(added.friends).toEqual([]);
    expect(added.members).toContainEqual({ id: ids.stranger, name: 'stranger', role });
    expect((await as.stranger.get(id)).json.role).toBe(role);
    expect(JSON.stringify(added)).not.toContain('@');
  });

  it('keeps the role of someone who is on it already', async () => {
    await befriend(ids.owner, ids.viewer);
    expect((await group()).friends).toEqual([]);
    expect((await as.owner.addFriend(id, ids.viewer, 'editor')).status).toBe(200);
    expect(await roleOf(ids.viewer)).toBe('viewer');
  });

  it('shows the owner’s friends to the owner only', async () => {
    await befriend(ids.owner, ids.stranger);
    await befriend(ids.editor, ids.removed);
    expect((await group(as.editor)).friends).toEqual([]);
    expect((await group()).friends.map(({ name }) => name)).toEqual(['stranger']);
  });

  it('is only for friends, and not for an owner of the trip role', async () => {
    for (const userId of [ids.stranger, '6a6fb1f4-9d1c-4f0a-9d53-0d5bb0f0f0f0', 'nonsense']) {
      expect((await as.owner.addFriend(id, userId)).status).toBe(userId === 'nonsense' ? 400 : 404);
    }
    await befriend(ids.owner, ids.stranger);
    expect((await as.owner.addFriend(id, ids.stranger, 'owner')).status).toBe(400);
    expect(await roleOf(ids.stranger)).toBeUndefined();
  });

  it('does not work once either of the two has removed the other', async () => {
    await befriend(ids.owner, ids.stranger);
    await db.delete(friendships);
    expect((await as.owner.addFriend(id, ids.stranger)).status).toBe(404);
  });

  it('needs a confirmed address on both sides', async () => {
    await befriend(ids.owner, ids.stranger);
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ids.stranger));
    expect(errorOf(await as.owner.addFriend(id, ids.stranger))).toEqual([404, 'NOT_FOUND']);
    await db.update(users).set({ emailVerified: false }).where(eq(users.id, ids.owner));
    expect(errorOf(await as.owner.addFriend(id, ids.stranger))).toEqual([403, 'EMAIL_UNCONFIRMED']);
  });

  it('keeps to the limit of members', async () => {
    const rows = await db
      .insert(users)
      .values(Array.from({ length: MAX_MEMBERS - 4 }, (_, i) => ({ name: `m${i}`, email: `m${i}@example.test` })))
      .returning();
    await db.insert(tripMembers).values(rows.map(({ id: userId }) => ({ tripId: id, userId, role: 'viewer' as const })));
    await befriend(ids.owner, ids.stranger);
    expect(errorOf(await as.owner.addFriend(id, ids.stranger))).toEqual([409, 'LIMIT_REACHED']);
  });

  it('cannot bring back someone who left, until they join by an invitation', async () => {
    await befriend(ids.owner, ids.editor);
    expect((await as.editor.removeMember(id, ids.editor)).status).toBe(200);
    expect((await group()).friends).toEqual([{ id: ids.editor, name: 'editor', left: true }]);
    expect(errorOf(await as.owner.addFriend(id, ids.editor))).toEqual([403, 'FORBIDDEN']);
    const { token } = (await as.owner.invite(id, { role: 'viewer' })).json;
    expect((await as.editor.join(token)).status).toBe(200);
    expect((await as.owner.removeMember(id, ids.editor)).status).toBe(200);
    // Removed by the owner, so the owner may change their mind.
    expect((await as.owner.addFriend(id, ids.editor)).status).toBe(200);
  });

  it('lets the friend leave again', async () => {
    await befriend(ids.owner, ids.stranger);
    await as.owner.addFriend(id, ids.stranger);
    expect((await as.stranger.removeMember(id, ids.stranger)).status).toBe(200);
    expect((await tripApi(ids.stranger).list()).json).toEqual([]);
  });

  it('is limited per day', async () => {
    await befriend(ids.owner, ids.stranger);
    for (let i = 0; i < 100; i++) expect((await as.owner.addFriend(id, ids.stranger)).status).toBe(200);
    expect(errorOf(await as.owner.addFriend(id, ids.stranger))).toEqual([429, 'RATE_LIMITED']);
  });
});

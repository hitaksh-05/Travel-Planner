import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as copyShared } from '@/app/api/v1/shared/[key]/copy/route';
import type { TripGroup, TripIdea } from '@/lib/domain/types';
import type { Db } from '../db/client';
import {
  accounts, activities, emailUsage, ideaVotes, privateBudgets, privateExpenses, tripIdeas, tripInvites, tripMembers, trips, users,
} from '../db/schema';
import type { Mail } from '../mail/mailer';
import * as mailer from '../mail/mailer';
import { reserveEmails, reserveInviteEmail } from '../mail/service';
import { getSharedTrip } from '../sharing/service';
import { callRoute, testDb } from '../testing';
import { groupTrip, tripApi } from '../trips/testTrips';

let db: Db;
let mail: Mail[];
let reset: () => Promise<void>;
beforeAll(async () => ({ db, mail, reset } = await testDb()));

let group: Awaited<ReturnType<typeof groupTrip>>;
let id: string;
let as: (typeof group)['as'];
let ids: (typeof group)['ids'];
beforeEach(async () => {
  await reset();
  group = await groupTrip(db);
  ({ as, ids } = group);
  id = group.trip.id;
});

const errorOf = ({ status, json }: { status: number; json: { error: { code: string } } }) => [status, json.error.code];
const link = async (role = 'viewer'): Promise<string> => (await as.owner.invite(id, { role })).json.token;
const namesOf = ({ members }: TripGroup) => members.map(({ name, role }) => `${name}: ${role}`);

describe('inviting', () => {
  it.each(['editor', 'viewer'])('a link lets someone join as %s, and works for several people', async (role) => {
    const token = await link(role);
    expect((await as.stranger.preview(token)).json).toEqual({
      title: 'Paris and Rome', startDate: '2027-03-01', endDate: '2027-03-10', ownerName: 'owner', role, tripId: null,
    });
    expect(errorOf(await as.stranger.get(id))).toEqual([404, 'NOT_FOUND']);
    expect((await as.stranger.join(token)).json).toEqual({ tripId: id });
    expect((await as.stranger.get(id)).json).toMatchObject({ role, memberCount: 5 });
    expect((await as.stranger.list()).json).toMatchObject([{ id, role, memberCount: 5 }]);
    expect((await as.removed.join(token)).status).toBe(200);
  });

  it('keeps the role of someone who is on the trip already', async () => {
    const token = await link('editor');
    expect((await as.viewer.preview(token)).json.tripId).toBe(id);
    for (const person of ['viewer', 'owner'] as const) {
      expect((await as[person].join(token)).json).toEqual({ tripId: id });
      expect((await as[person].get(id)).json.role).toBe(person);
    }
  });

  it('stores nothing that would open the trip, and shows links only to the owner, without their secret', async () => {
    const token = await link();
    expect(JSON.stringify(await db.select().from(tripInvites))).not.toContain(token);
    const seen = (await as.owner.members(id)).json as TripGroup;
    expect(seen.invites).toEqual([{ id: expect.any(String), role: 'viewer', expiresAt: expect.any(String) }]);
    expect(Date.parse(seen.invites[0].expiresAt) - Date.now()).toBeGreaterThan(6.9 * 24 * 60 * 60 * 1000);
    expect((await as.editor.members(id)).json.invites).toEqual([]);
  });

  it('a link stops working after 7 days, when it is withdrawn, and with the trip', async () => {
    const refused = async (token: string) => {
      expect(errorOf(await as.stranger.preview(token))).toEqual([400, 'LINK_INVALID']);
      expect(errorOf(await as.stranger.join(token))).toEqual([400, 'LINK_INVALID']);
    };
    await refused('made-up');
    const old = await link();
    await db.update(tripInvites).set({ expiresAt: sql`now() - interval '1 second'` });
    await refused(old);
    expect((await as.owner.members(id)).json.invites).toEqual([]);

    const withdrawn = await link();
    const [{ id: inviteId }] = (await as.owner.members(id)).json.invites;
    expect((await as.owner.withdraw(id, inviteId)).json.invites).toEqual([]);
    expect((await as.owner.withdraw(id, inviteId)).status).toBe(200);
    await refused(withdrawn);

    const last = await link();
    const { version } = (await as.owner.get(id)).json;
    await as.owner.remove(id, { version });
    await refused(last);
  });

  it('joining and inviting need a confirmed address and a login', async () => {
    const token = await link();
    expect((await tripApi().join(token)).status).toBe(401);
    expect((await tripApi().preview(token)).status).toBe(401);
    await db.update(users).set({ emailVerified: false });
    expect(errorOf(await as.stranger.join(token))).toEqual([403, 'EMAIL_UNCONFIRMED']);
    expect((await as.stranger.preview(token)).status).toBe(200);
    expect(errorOf(await as.owner.invite(id, { role: 'viewer' }))).toEqual([403, 'EMAIL_UNCONFIRMED']);
  });

  it('nobody is invited as an owner', async () => {
    expect((await as.owner.invite(id, { role: 'owner' })).status).toBe(400);
    expect((await as.owner.changeRole(id, ids.viewer, 'owner')).status).toBe(400);
  });

  it('stops at 20 members, also when two join at once', async () => {
    const token = await link();
    const more = await db
      .insert(users)
      .values(Array.from({ length: 17 }, (_, i) => ({ name: `P${i}`, email: `p${i}@example.test`, emailVerified: true })))
      .returning();
    // Four are on it, so there is room for 16.
    await db.insert(tripMembers).values(more.slice(0, 15).map((user) => ({ tripId: id, userId: user.id, role: 'viewer' as const })));
    const replies = await Promise.all(more.slice(15).map((user) => tripApi(user.id).join(token)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(replies.find(({ status }) => status === 409)!.json.error).toMatchObject({ code: 'LIMIT_REACHED', details: { max: 20 } });
    expect((await as.owner.get(id)).json.memberCount).toBe(20);
  });

  it('has at most 20 links at once', async () => {
    for (let i = 0; i < 20; i++) await link();
    expect((await as.owner.invite(id, { role: 'viewer' })).json.error).toMatchObject({ code: 'LIMIT_REACHED', details: { max: 20 } });
  });
});

describe('inviting by email', () => {
  const send = (email = 'friend@example.test') => as.owner.invite(id, { role: 'editor', email });

  it('sends the link, says nothing of the trip or its people, and keeps the address nowhere', async () => {
    const { status, json } = await send();
    expect(status).toBe(200);
    expect(json.token).toBeNull();
    expect(json.group.invites).toHaveLength(1);
    expect(mail).toHaveLength(1);
    expect(mail[0].to).toBe('friend@example.test');
    expect(mail[0].text).not.toMatch(/Paris|owner@|by owner/);
    const token = /\/join#token=([\w-]+)/.exec(mail[0].text)![1];
    expect((await as.stranger.join(token)).status).toBe(200);
    expect((await as.stranger.get(id)).json.role).toBe('editor');
    expect(JSON.stringify(await db.select().from(tripInvites))).not.toContain('friend');
  });

  it('counts towards the limits for emails, which refuse before a link is stored', async () => {
    for (let i = 0; i < 5; i++) expect((await send(`f${i}@example.test`)).status).toBe(200);
    expect(errorOf(await send('f6@example.test'))).toEqual([429, 'RATE_LIMITED']);
    await db.update(emailUsage).set({ count: 400 });
    expect(await db.$count(tripInvites)).toBe(5);
    expect(mail).toHaveLength(5);
  });

  it('sends one mailbox 2 invitations a day, and leaves the account emails of both sides alone', async () => {
    const address = 'stranger@example.test';
    for (let i = 0; i < 2; i++) expect((await send(address)).status).toBe(200);
    expect(errorOf(await send('Stranger+again@example.test'))).toEqual([429, 'RATE_LIMITED']);
    for (let i = 0; i < 2; i++) expect((await send(`f${i}@example.test`)).status).toBe(200);
    // Such as a password reset, for who was invited and for who invited.
    for (let i = 0; i < 5; i++) await reserveEmails(ids.stranger, [address], 'net');
    for (let i = 0; i < 5; i++) await reserveEmails(ids.owner, ['owner@example.test'], 'net');
  });

  it('takes only a quarter of the emails of a day, so that account emails still go out', async () => {
    for (let i = 0; i < 100; i++) await reserveInviteEmail(`u${i}`, `p${i}@example.test`, `n${i}`);
    expect(errorOf(await send())).toEqual([503, 'EMAIL_QUOTA']);
    expect(await db.$count(tripInvites)).toBe(0);
    await reserveEmails(ids.owner, ['owner@example.test'], 'net');
    expect(await db.select().from(emailUsage)).toMatchObject([{ count: 101 }]);
  });

  it('uses up no emails for people who may not invite', async () => {
    for (const person of ['editor', 'viewer', 'removed', 'stranger'] as const) {
      await as[person].invite(id, { role: 'viewer', email: 'friend@example.test' });
    }
    expect(await db.$count(emailUsage)).toBe(0);
    expect(mail).toHaveLength(0);
  });

  it('leaves no link behind if the email cannot be sent', async () => {
    vi.spyOn(mailer, 'getMailer').mockReturnValue({ send: async () => Promise.reject(new Error('down')) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send()).status).toBe(500);
    expect(await db.$count(tripInvites)).toBe(0);
  });
});

describe('members', () => {
  it('see each other’s names and roles, the owner first, but no addresses', async () => {
    for (const person of ['owner', 'editor', 'viewer'] as const) {
      const { json } = await as[person].members(id);
      expect(namesOf(json)).toEqual(['owner: owner', 'editor: editor', 'other: viewer', 'viewer: viewer']);
      expect(JSON.stringify(json)).not.toContain('@');
    }
  });

  it('can be given another role, which counts at once and withdraws links for editors', async () => {
    const [editors, viewers] = [await link('editor'), await link('viewer')];
    expect(namesOf((await as.owner.changeRole(id, ids.viewer, 'editor')).json)).toContain('viewer: editor');
    expect((await as.stranger.preview(editors)).status).toBe(200);
    expect(namesOf((await as.owner.changeRole(id, ids.editor, 'viewer')).json)).toContain('editor: viewer');
    const { version } = group.trip;
    expect((await as.viewer.update(id, { version, title: 'New' })).status).toBe(200);
    expect(errorOf(await as.editor.update(id, { version: version + 1, title: 'No' }))).toEqual([403, 'FORBIDDEN']);
    // Or they could leave and come back as an editor.
    expect(errorOf(await as.stranger.preview(editors))).toEqual([400, 'LINK_INVALID']);
    expect((await as.stranger.preview(viewers)).status).toBe(200);
  });

  it('who were removed are out at once and cannot come back with a link they have', async () => {
    const token = await link();
    expect(namesOf((await as.owner.removeMember(id, ids.editor)).json)).not.toContain('editor: editor');
    expect(errorOf(await as.editor.get(id))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await as.editor.join(token))).toEqual([400, 'LINK_INVALID']);
  });

  it('can leave, but the owner cannot, and nobody else removes anyone', async () => {
    expect(errorOf(await as.editor.removeMember(id, ids.viewer))).toEqual([403, 'FORBIDDEN']);
    expect(errorOf(await as.editor.removeMember(id, ids.owner))).toEqual([403, 'FORBIDDEN']);
    expect(errorOf(await as.owner.removeMember(id, ids.owner))).toEqual([403, 'FORBIDDEN']);
    expect(errorOf(await as.owner.changeRole(id, ids.owner, 'viewer'))).toEqual([403, 'FORBIDDEN']);
    expect(errorOf(await as.owner.removeMember(id, 'nope'))).toEqual([404, 'NOT_FOUND']);
    expect(await as.viewer.removeMember(id, ids.viewer)).toMatchObject({ status: 200, json: null });
    expect(errorOf(await as.viewer.get(id))).toEqual([404, 'NOT_FOUND']);
  });

  it('get a conflict with the newest trip, with their own role, when someone else was faster', async () => {
    const { version } = group.trip;
    await as.owner.update(id, { version, title: 'Faster' });
    const { status, json } = await as.editor.update(id, { version, title: 'Slower' });
    expect([status, json.error.code]).toEqual([409, 'STALE_VERSION']);
    expect(json.error.details.trip).toMatchObject({ title: 'Faster', role: 'editor' });
  });

  it('do not get the link of a trip that is no longer public, which would work again later', async () => {
    const published = (await as.owner.publish(id, { version: group.trip.version })).json;
    expect((await as.viewer.get(id)).json.shareKey).toBe(published.shareKey);
    await as.owner.unpublish(id, { version: published.version });
    expect((await as.owner.get(id)).json.shareKey).toBe(published.shareKey);
    expect((await as.editor.get(id)).json.shareKey).toBeNull();
  });

  it('a deleted account leaves the trips of others, and takes its own along', async () => {
    await as.viewer.suggest(id, { cityKey: 'tokyo' });
    await as.viewer.setMyTarget(id, { targetMinor: 5 });
    await db.delete(users).where(eq(users.id, ids.viewer));
    expect((await as.owner.ideas(id)).json).toMatchObject([{ suggestedBy: null, yes: 0 }]);
    expect(await db.$count(privateBudgets)).toBe(0);
    expect((await as.editor.get(id)).json.memberCount).toBe(3);
    await db.delete(users).where(eq(users.id, ids.owner));
    expect(errorOf(await as.editor.get(id))).toEqual([404, 'NOT_FOUND']);
    expect(await db.$count(tripIdeas)).toBe(0);
    expect(await db.$count(accounts)).toBe(0);
  });
});

describe('ideas', () => {
  const summary = (ideas: TripIdea[]) => ideas.map(({ name, city, yes, no, vote }) => [name ?? city.name, yes, no, vote]);

  it('are suggested by any member and voted on, once each', async () => {
    const [tokyo] = (await as.viewer.suggest(id, { cityKey: 'tokyo', note: 'Cherry blossom' })).json as TripIdea[];
    expect(tokyo).toMatchObject({ name: null, note: 'Cherry blossom', suggestedBy: 'viewer', removable: true, yes: 1, no: 0, vote: 'yes' });
    const [, own] = (await as.editor.suggest(id, { cityKey: 'rome', name: 'Gelato' })).json as TripIdea[];
    await as.owner.vote(id, own.id, 'yes');
    await as.viewer.vote(id, own.id, 'yes');
    await as.viewer.vote(id, own.id, 'yes');
    await as.editor.vote(id, tokyo.id, 'no');
    // The one that more people want has moved up.
    expect(summary((await as.editor.ideas(id)).json)).toEqual([['Gelato', 3, 0, 'yes'], ['Tokyo', 1, 1, 'no']]);
    expect(summary((await as.owner.vote(id, own.id, null)).json)).toEqual([['Gelato', 2, 0, null], ['Tokyo', 1, 1, null]]);
    expect(await db.$count(ideaVotes)).toBe(4);
  });

  it('leave the version of the trip alone, so nobody gets a conflict', async () => {
    const [{ id: ideaId }] = (await as.viewer.suggest(id, { cityKey: 'tokyo' })).json;
    await as.editor.vote(id, ideaId, 'yes');
    await as.viewer.removeIdea(id, ideaId);
    expect((await as.owner.get(id)).json).toEqual(group.trip);
  });

  it('can be removed by who suggested them, or by an editor', async () => {
    const [{ id: ideaId }] = (await as.viewer.suggest(id, { cityKey: 'tokyo' })).json;
    expect((await as.other.ideas(id)).json[0].removable).toBe(false);
    expect(errorOf(await as.other.removeIdea(id, ideaId))).toEqual([403, 'FORBIDDEN']);
    expect((await as.viewer.removeIdea(id, ideaId)).json).toEqual([]);
  });

  it('a town is added to the end of the route, and asks before the trip gets longer', async () => {
    const [{ id: ideaId }] = (await as.viewer.suggest(id, { cityKey: 'tokyo' })).json;
    const { version } = group.trip;
    expect((await as.editor.addIdea(id, ideaId, { version })).status).toBe(400);
    const asked = await as.editor.addIdea(id, ideaId, { version, nights: 9 });
    expect(errorOf(asked)).toEqual([409, 'CONFIRM_REQUIRED']);
    expect((await as.editor.ideas(id)).json).toHaveLength(1);
    const added = await as.editor.addIdea(id, ideaId, { version, nights: 9, confirm: true });
    expect(added.json.stops.at(-1)).toMatchObject({ nights: 9, city: { key: 'tokyo' } });
    expect((await as.editor.ideas(id)).json).toEqual([]);
  });

  it('an activity is added to its town without a day, with what the catalogue knows', async () => {
    const [activity] = await db
      .select()
      .from(activities)
      .where(sql`${activities.cityId} = (select id from app.cities where key = 'rome') and ${activities.costInr} > 0`)
      .limit(1);
    const [listed] = (await as.viewer.suggest(id, { cityKey: 'rome', activityKey: activity.key, note: 'Please' })).json as TripIdea[];
    expect(listed.name).toBe(activity.name);
    const [paris, rome] = group.trip.stops;
    const { version } = group.trip;
    expect((await as.editor.addIdea(id, listed.id, { version, stopId: paris.id })).status).toBe(400);
    expect((await as.editor.addIdea(id, listed.id, { version })).status).toBe(400);
    const { json } = await as.editor.addIdea(id, listed.id, { version, stopId: rome.id });
    expect(json.stops[1].activities.at(-1)).toMatchObject({
      activityKey: activity.key, name: activity.name, dayOffset: null, startTime: null, note: 'Please', costMinor: expect.any(Number),
    });

    // Another one leaves the catalogue before it is added.
    const [own] = (await as.viewer.suggest(id, { cityKey: 'rome', activityKey: activity.key })).json as TripIdea[];
    await db.update(tripIdeas).set({ activityId: null });
    const again = await as.editor.addIdea(id, own.id, { version: version + 1, stopId: rome.id });
    expect(again.json.stops[1].activities.at(-1)).toMatchObject({ activityKey: null, name: activity.name, costMinor: null });
  });

  it('has limits and refuses what does not exist', async () => {
    expect((await as.viewer.suggest(id, { cityKey: 'atlantis' })).status).toBe(400);
    expect((await as.viewer.suggest(id, { cityKey: 'rome', activityKey: 'nope' })).status).toBe(400);
    expect((await as.viewer.suggest(id, { cityKey: 'rome', activityKey: 'nope', name: 'Both' })).status).toBe(400);
    expect((await as.viewer.vote(id, 'nope', 'yes')).status).toBe(404);
    await as.viewer.suggest(id, { cityKey: 'rome' });
    const [{ cityId }] = await db.select({ cityId: tripIdeas.cityId }).from(tripIdeas);
    await db.insert(tripIdeas).values(Array.from({ length: 99 }, () => ({ tripId: id, cityId })));
    expect((await as.viewer.suggest(id, { cityKey: 'rome' })).json.error).toMatchObject({ code: 'LIMIT_REACHED', details: { max: 100 } });
  });
});

describe('a private budget', () => {
  const SECRET = 'Surprise ring for Zoe';
  const AMOUNT = 7_654_321;
  const TARGET = 98_765_432;
  const fill = async () => {
    await as.editor.setMyTarget(id, { targetMinor: TARGET });
    return as.editor.addMyExpense(id, { title: SECRET, amountMinor: AMOUNT });
  };

  it('is there for its member', async () => {
    expect((await as.editor.myBudget(id)).json).toEqual({ currency: 'INR', targetMinor: null, expenses: [] });
    const { json } = await fill();
    expect(json).toEqual({
      currency: 'INR', targetMinor: TARGET, expenses: [{ id: expect.any(String), title: SECRET, amountMinor: AMOUNT }],
    });
    expect((await as.editor.myBudget(id)).json).toEqual(json);
  });

  it('is in no response to anyone else, and changes nothing they can notice', async () => {
    const [{ updatedAt }] = await db.select({ updatedAt: trips.updatedAt }).from(trips);
    const { json: mine } = await fill();
    expect((await db.select({ updatedAt: trips.updatedAt }).from(trips))[0].updatedAt).toEqual(updatedAt);
    expect((await as.owner.get(id)).json).toEqual(group.trip);

    // Someone with the id of the expense can do nothing with it.
    const expenseId = mine.expenses[0].id;
    for (const person of ['owner', 'viewer'] as const) {
      expect((await as[person].myBudget(id)).json).toEqual({ currency: 'INR', targetMinor: null, expenses: [] });
      expect((await as[person].removeMyExpense(id, expenseId)).status).toBe(404);
      expect((await as[person].removeExpense(id, expenseId, { version: group.trip.version })).status).toBe(person === 'owner' ? 404 : 403);
    }

    const published = (await as.owner.publish(id, { version: group.trip.version })).json;
    const params = { key: published.shareKey };
    const responses: unknown[] = [published, await getSharedTrip(published.shareKey)];
    for (const person of ['owner', 'viewer', 'stranger'] as const) {
      const user = ids[person];
      responses.push(
        await as[person].get(id), await as[person].list(), await as[person].check(id), await as[person].members(id), await as[person].ideas(id),
        await as[person].update(id, { version: 0, title: 'Out of date' }),
        await callRoute(copyShared, { user, params, body: { startDate: '2028-01-01', clientToken: crypto.randomUUID() } }),
      );
    }
    // Not even their own copy of the trip has it.
    const copy = await callRoute(copyShared, { user: ids.editor, params, body: { startDate: '2028-01-01', clientToken: crypto.randomUUID() } });
    expect((await as.editor.myBudget(copy.json.id)).json.expenses).toEqual([]);
    responses.push(copy, await as.editor.get(id), await as.editor.list());
    const text = JSON.stringify(responses);
    expect(text).toContain('Paris');
    for (const secret of [SECRET, String(AMOUNT), String(TARGET), expenseId]) expect(text).not.toContain(secret);
  });

  it('goes when its member leaves or is removed, and is not there when they come back', async () => {
    await fill();
    await as.viewer.addMyExpense(id, { title: 'Hat', amountMinor: 5 });
    await as.owner.removeMember(id, ids.editor);
    await as.viewer.removeMember(id, ids.viewer);
    expect(await db.$count(privateExpenses)).toBe(0);
    expect(await db.$count(privateBudgets)).toBe(0);
    await as.editor.join(await link());
    expect((await as.editor.myBudget(id)).json.expenses).toEqual([]);
  });

  it('keeps its amounts and currency when an editor changes the trip’s', async () => {
    const { json } = await fill();
    await as.owner.changeCurrency(id, { version: group.trip.version, currency: 'EUR' });
    expect((await as.editor.myBudget(id)).json).toEqual(json);
    // Typed while the page still showed another currency.
    const mixed = await as.editor.addMyExpense(id, { currency: 'EUR', title: 'Hat', amountMinor: 5 });
    expect(mixed.json.error.details.issues).toEqual([{ path: 'currency', code: 'changed' }]);
    expect((await as.viewer.myBudget(id)).json.currency).toBe('EUR');
    // Once it is empty it starts over.
    await as.editor.removeMyExpense(id, json.expenses[0].id);
    expect((await as.editor.setMyTarget(id, { targetMinor: null })).json).toEqual({ currency: 'EUR', targetMinor: null, expenses: [] });
    expect((await as.editor.setMyTarget(id, { currency: 'EUR', targetMinor: 5 })).json.currency).toBe('EUR');
  });

  it('has at most 200 expenses', async () => {
    await fill();
    await db.insert(privateExpenses).values(Array.from({ length: 199 }, () => ({ tripId: id, userId: ids.editor, title: 'x', amountMinor: 1 })));
    expect((await as.editor.addMyExpense(id, { title: 'x', amountMinor: 1 })).json.error).toMatchObject({ code: 'LIMIT_REACHED', details: { max: 200 } });
    expect((await as.viewer.addMyExpense(id, { title: 'x', amountMinor: 1 })).status).toBe(200);
  });
});

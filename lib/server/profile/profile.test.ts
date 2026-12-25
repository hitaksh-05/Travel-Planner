import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GET, PATCH } from '@/app/api/v1/me/route';
import { GET as getSavedCities } from '@/app/api/v1/me/saved-cities/route';
import { DELETE as unsaveCity, PUT as saveCity } from '@/app/api/v1/me/saved-cities/[key]/route';
import { DELETE as unsaveItinerary, PUT as saveItinerary } from '@/app/api/v1/me/saved-itineraries/[key]/route';
import type { Db } from '../db/client';
import { itineraries, users } from '../db/schema';
import { callRoute, testDb } from '../testing';

let db: Db;
let reset: () => Promise<void>;
let user: string;
let other: string;
beforeAll(async () => {
  ({ db, reset } = await testDb());
});
beforeEach(async () => {
  await reset();
  const rows = await db
    .insert(users)
    .values([
      { name: 'Ana', email: 'ana@example.test' },
      { name: 'Ben', email: 'ben@example.test' },
    ])
    .returning();
  [user, other] = rows.map(({ id }) => id);
});

const me = async (id = user) => (await callRoute(GET, { user: id })).json;
const patch = (body: unknown) => callRoute(PATCH, { user, method: 'PATCH', body });

describe('the profile', () => {
  it('needs a login', async () => {
    expect((await callRoute(GET, {})).status).toBe(401);
    expect((await callRoute(PATCH, { method: 'PATCH', body: {} })).status).toBe(401);
    expect((await callRoute(saveCity, { method: 'PUT', params: { key: 'rome' } })).status).toBe(401);
  });

  it('changes only the fields that were sent', async () => {
    expect((await patch({ photoUrl: 'https://img.example/a.jpg', currency: 'JPY' })).status).toBe(200);
    const { json } = await patch({ name: ' مرحبا <b>😀</b> ' });
    expect(json).toMatchObject({ name: 'مرحبا <b>😀</b>', photoUrl: 'https://img.example/a.jpg', currency: 'JPY' });
    expect(await me()).toEqual(json);
    expect((await patch({})).json).toEqual(json);
    expect(await me(other)).toMatchObject({ name: 'Ben', photoUrl: null, currency: 'INR' });
  });

  it('defect 19: accepts an empty or https photo link', async () => {
    for (const photoUrl of ['https://img.example/a.jpg?w=1', '', null]) {
      expect((await patch({ photoUrl })).json.photoUrl).toBe(photoUrl || null);
    }
  });

  it.each([
    'http://img.example/a.jpg',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'https:',
    '/a.jpg',
    `https://img.example/${'a'.repeat(2_000)}`,
  ])('defect 19: refuses the photo link %s', async (photoUrl) => {
    expect((await patch({ photoUrl })).status).toBe(400);
    expect((await me()).photoUrl).toBeNull();
  });

  it.each([
    ['Ana\nBen', 'line_break'],
    ['\u200f \u200b', 'invisible'],
  ])('refuses the name %j', async (name, code) => {
    const reply = await patch({ name });
    expect(reply.status).toBe(400);
    expect(reply.json.error.details.issues).toEqual([{ path: 'name', code }]);
    expect((await me()).name).toBe('Ana');
  });

  it.each([{ name: ' ' }, { name: 'x'.repeat(101) }, { currency: 'XXX' }, { email: 'x@example.test' }, { role: 'admin' }])(
    'refuses %j',
    async (body) => {
      const before = await me();
      expect((await patch(body)).status).toBe(400);
      expect(await me()).toEqual(before);
    },
  );
});

describe('saved places', () => {
  it('are kept for each person, once', async () => {
    const save = (key: string) => callRoute(saveCity, { user, method: 'PUT', params: { key } });
    await Promise.all([save('rome'), save('rome'), save('paris')]);
    expect((await me()).savedCityKeys).toEqual(['paris', 'rome']);
    expect((await me(other)).savedCityKeys).toEqual([]);

    const saved = async (user: string) => (await callRoute(getSavedCities, { user })).json;
    expect(await saved(user)).toEqual([expect.objectContaining({ name: 'Paris' }), expect.objectContaining({ name: 'Rome' })]);
    expect(await saved(other)).toEqual([]);
    expect((await callRoute(getSavedCities, {})).status).toBe(401);

    const remove = () => callRoute(unsaveCity, { user, method: 'DELETE', params: { key: 'rome' } });
    expect((await remove()).json.savedCityKeys).toEqual(['paris']);
    expect((await remove()).status).toBe(200);
    expect((await save('atlantis')).status).toBe(404);
  });

  it('include ready-made trips, but only published ones', async () => {
    const [{ key }] = await db.select().from(itineraries).limit(1);
    const save = () => callRoute(saveItinerary, { user, method: 'PUT', params: { key } });
    expect((await save()).json.savedItineraryKeys).toEqual([key]);
    await callRoute(unsaveItinerary, { user, method: 'DELETE', params: { key } });
    expect((await me()).savedItineraryKeys).toEqual([]);
    await save();
    await db.update(itineraries).set({ published: false }).where(eq(itineraries.key, key));
    expect((await me()).savedItineraryKeys).toEqual([]);
    expect((await save()).status).toBe(404);
  });
});

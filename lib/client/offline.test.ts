import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claim, forgetSaved, keepOnly, readSaved, removeSaved, saveTrip, type Outline } from './offline';

const outline = (id: string): Outline => ({ id, title: `Trip ${id}`, summary: [], sections: [] });
const ids = () => readSaved().trips.map(({ id }) => id);

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('trips saved on the device', () => {
  it('saves only for the account that claimed the device', () => {
    saveTrip('ana', outline('a'));
    expect(ids()).toEqual([]);
    claim('ana');
    saveTrip('ben', outline('b'));
    saveTrip('ana', outline('a'));
    expect(ids()).toEqual(['a']);
    expect(readSaved().trips[0].savedAt).toBeGreaterThan(0);
  });

  it('keeps the trips when the same account claims again, and drops them for another one', () => {
    claim('ana');
    saveTrip('ana', outline('a'));
    claim('ana');
    expect(ids()).toEqual(['a']);
    claim('ben');
    expect(ids()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('leaves alone what another tab saved for another account', () => {
    claim('ana');
    stored.set('offlineTrips', JSON.stringify({ user: 'ben', trips: [{ ...outline('b'), savedAt: Date.now() }] }));
    saveTrip('ana', outline('a'));
    expect(readSaved().user).toBe('ben');
    expect(ids()).toEqual(['b']);
  });

  it('forgets everything, and a late save brings nothing back', () => {
    claim('ana');
    saveTrip('ana', outline('a'));
    forgetSaved();
    saveTrip('ana', outline('a'));
    expect(stored.size).toBe(0);
  });

  it('removes one trip, and those that are no longer the person’s', () => {
    claim('ana');
    for (const id of ['a', 'b', 'c']) saveTrip('ana', outline(id));
    removeSaved('b');
    expect(ids()).toEqual(['c', 'a']);
    keepOnly('ana', ['a']);
    expect(ids()).toEqual(['a']);
  });

  it('keeps the twenty opened last, and none older than a login lasts', () => {
    vi.useFakeTimers();
    claim('ana');
    for (let i = 0; i < 25; i++) saveTrip('ana', outline(String(i)));
    expect(ids()).toHaveLength(20);
    expect(ids()[0]).toBe('24');
    vi.advanceTimersByTime(31 * 24 * 60 * 60 * 1000);
    expect(ids()).toEqual([]);
    vi.useRealTimers();
  });

  it('works where storage is blocked or holds nonsense', () => {
    stored.set('offlineTrips', '{nonsense');
    expect(ids()).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    claim('ana');
    saveTrip('ana', outline('a'));
    forgetSaved();
    expect(ids()).toEqual([]);
  });
});

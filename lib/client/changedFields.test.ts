import { expect, it } from 'vitest';
import { changedFields } from './changedFields';

it('changedFields finds changes at any depth, whatever the order of the fields', () => {
  const before = { title: 'Alps', costs: { food: 1, rooms: 2 }, days: [{ city: 'rome', activities: ['Walk'] }], cover: null };
  const same = { title: 'Alps', costs: { rooms: 2, food: 1 }, days: [{ activities: ['Walk'], city: 'rome' }], cover: null };
  expect(changedFields(before, same)).toEqual({});
  expect(changedFields(before, { ...same, costs: { food: 1, rooms: 3 } })).toEqual({ costs: { food: 1, rooms: 3 } });
  const longer = [{ city: 'rome', activities: ['Walk', 'Swim'] }];
  expect(changedFields(before, { ...same, days: longer })).toEqual({ days: longer });
  expect(changedFields<{ cover: string | null }>({ cover: null }, { cover: 'x' })).toEqual({ cover: 'x' });
});

import type { Locator, Page } from '@playwright/test';
import { haveAccount, haveTrip, open, routeOf, saving, send } from './support/steps';
import { expect, test } from './support/test';

/** Drags with the mouse, or with a finger on a phone. */
async function drag(page: Page, from: Locator, to: Locator, isMobile: boolean): Promise<void> {
  // Both have to be in view, or the finger would point beside the screen.
  const middle = ((await middleOf(from)).y + (await middleOf(to)).y) / 2;
  await page.evaluate((y) => window.scrollBy({ top: y - window.innerHeight / 2, behavior: 'instant' }), middle);
  const [start, end] = [await middleOf(from), await middleOf(to)];
  const steps = Array.from({ length: 10 }, (_, i) => ({
    x: start.x + ((end.x - start.x) * (i + 1)) / 10,
    y: start.y + ((end.y - start.y) * (i + 1)) / 10,
  }));
  if (!isMobile) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const { x, y } of steps) await page.mouse.move(x, y);
    await page.mouse.up();
    return;
  }
  // Real touches, which the browser may also take for scrolling.
  const browser = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    browser.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [start]);
  for (const point of steps) await touch('touchMove', [point]);
  await touch('touchEnd', []);
  await browser.detach();
}

async function middleOf(target: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

test('cities are put in order by dragging', async ({ page, db, isMobile }) => {
  await haveAccount(page, db, 'Dan Dragger');
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=destinations`);
  const handle = (city: string) => page.getByRole('button', { name: `Drag ${city}` });
  await saving(page, () => drag(page, handle('Rome'), handle('Paris'), isMobile));
  await expect(routeOf(page)).toHaveText(['Paris', 'Rome', 'London']);
  await page.reload();
  await expect(routeOf(page)).toHaveText(['Paris', 'Rome', 'London']);
});

test('an activity is dragged to another day', async ({ page, db, isMobile }) => {
  await haveAccount(page, db, 'Dina Dragger');
  const { id, version, stops } = await haveTrip(page);
  await send(page, 'POST', `/api/v1/trips/${id}/stops/${stops[0].id}/activities`, {
    version, name: 'Opera', category: 'culture', dayOffset: 0, startTime: null, durationMin: null, costMinor: 0, costBasis: 'person', note: '',
  });
  await open(page, `/trips/${id}?tab=itinerary`);
  const day = (number: number) => page.getByRole('region', { name: new RegExp(`^Day ${number} · `) }).first();
  await expect(day(1)).toContainText('Opera');
  await saving(page, () => drag(page, page.getByRole('button', { name: 'Drag Opera' }), day(2), isMobile));
  await expect(day(2)).toContainText('Opera');
  await expect(day(1)).not.toContainText('Opera');
  await page.reload();
  await expect(day(2)).toContainText('Opera');
});

test('on a phone, a city keeps its controls on one line that is easy to press', async ({ page, db, isMobile }) => {
  test.skip(!isMobile, 'Only narrow screens lack the room.');
  await haveAccount(page, db, 'Nina Narrow');
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=destinations`);
  const city = page.getByRole('list', { name: 'Your route' }).getByRole('listitem').first();
  const names = ['One night less in Rome', 'One more night in Rome', 'Move Rome up', 'Move Rome down', 'Remove Rome'];
  const boxes = await Promise.all(names.map(async (name) => (await city.getByRole('button', { name }).boundingBox())!));
  const [first] = boxes;
  for (const { y, height, width } of boxes) {
    expect(Math.abs(y + height / 2 - (first.y + first.height / 2))).toBeLessThan(2);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(40);
  }
  expect((await city.boundingBox())!.height).toBeLessThan(290);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

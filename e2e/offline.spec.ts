import type { Page } from '@playwright/test';
import { expectNoSidewaysScroll, haveAccount, haveTrip, logIn, open, send } from './support/steps';
import { expect, test } from './support/test';

/** Waits until the service worker serves this page's site. */
const ready = (page: Page) => page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
const copies = (page: Page) => page.evaluate(() => localStorage.getItem('offlineTrips'));
/** The browser notes every request that fails while there is no connection. That is expected here. */
const forgetLostRequests = (complaints: string[]) =>
  complaints.splice(0, complaints.length, ...complaints.filter((text) => !/ERR_(INTERNET_DISCONNECTED|FAILED)/.test(text)));
/** Everything the service worker has kept. */
const cached = (page: Page) =>
  page.evaluate(async () => {
    const all: string[] = [];
    for (const name of await caches.keys()) all.push(...(await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname));
    return all;
  });

test('an opened trip can be read, but not changed, without a connection', async ({ page, db, context, complaints }) => {
  await haveAccount(page, db, 'Olive Offline');
  const { id } = await haveTrip(page, { title: 'Read me later' });
  await open(page, `/trips/${id}?tab=destinations`);
  await ready(page);
  await expect.poll(() => copies(page)).toContain('Read me later');

  await context.setOffline(true);
  // The open page says so and switches changes off.
  await expect(page.getByText(/You are offline\..*Saved on this device/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Remove Rome/ })).toBeDisabled();

  // Another part of the trip cannot be loaded, so the copy is shown.
  await page.goto(`/trips/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Read me later' })).toBeVisible();
  await expect(page.getByText(/Offline copy, saved/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /Rome/ }).first()).toBeVisible();
  await expect(page.locator('input, select, textarea')).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await page.getByRole('link', { name: 'All saved trips' }).click();
  await expect(page.getByRole('link', { name: 'Read me later' })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole('heading', { level: 1, name: 'My trips' })).toBeVisible();

  // Nothing of the site's pages and server answers is kept.
  for (const path of await cached(page)) expect(path).toMatch(/^\/(offline$|_next\/static\/)/);
  forgetLostRequests(complaints);
});

test('logging out removes the copies, and another account sees none', async ({ page, db, context, complaints }) => {
  const first = await haveAccount(page, db, 'Faye First');
  const { id } = await haveTrip(page, { title: 'Only mine' });
  await open(page, `/trips/${id}`);
  await ready(page);
  await expect.poll(() => copies(page)).toContain('Only mine');

  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => copies(page)).toBeNull();

  await context.setOffline(true);
  await page.goto(`/trips/${id}`);
  await expect(page.getByText('This trip is not saved on this device.')).toBeVisible();
  await expect(page.getByText('Only mine')).toHaveCount(0);

  // Back online, the page loads itself again, which leads to the login and back.
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/login\?returnTo=/);

  // A copy left by a login that ended elsewhere goes with the next account.
  await logIn(page, first.email);
  await expect(page.getByRole('heading', { level: 1, name: 'Only mine' })).toBeVisible();
  await expect.poll(() => copies(page)).toContain('Only mine');
  await context.clearCookies();
  await haveAccount(page, db, 'Sam Second');
  await page.goto('/login');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect.poll(() => copies(page)).toBeNull();
  forgetLostRequests(complaints);
});

test('deleting the trip or the account removes the copy', async ({ page, db }) => {
  await haveAccount(page, db, 'Dee Deleter');
  const gone = await haveTrip(page, { title: 'Gone soon' });
  const kept = await haveTrip(page, { title: 'Stays' });
  for (const { id } of [gone, kept]) {
    await open(page, `/trips/${id}`);
    await expect.poll(() => copies(page)).toContain(id);
  }
  await send(page, 'DELETE', `/api/v1/trips/${gone.id}`, { version: gone.version });
  await open(page, '/trips');
  await expect.poll(() => copies(page)).not.toContain('Gone soon');
  expect(await copies(page)).toContain('Stays');

  await open(page, '/profile');
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await page.getByRole('dialog').getByLabel('Password').fill('a-long-e2e-password');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => copies(page)).toBeNull();
});

test('the site can be installed, in the language of the visitor', async ({ page, request }) => {
  await page.context().addCookies([{ name: 'locale', value: 'fr', url: 'http://localhost:3100' }]);
  await open(page, '/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest?lang=fr');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#10261F');
  const manifest = await (await request.get('/manifest.webmanifest?lang=fr')).json();
  expect(manifest).toMatchObject({ lang: 'fr', display: 'standalone' });
  for (const { src } of manifest.icons) expect((await request.get(src)).headers()['content-type']).toBe('image/png');
  const icon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(icon!)).ok()).toBe(true);
  expect(await (await request.get('/offline?lang=fr')).text()).toContain('Pas de connexion');
});

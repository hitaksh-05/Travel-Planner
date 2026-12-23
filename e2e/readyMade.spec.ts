import { fillSignUp, haveAccount, isReady, open, openTab, routeOf, saving, somebody } from './support/steps';
import { expect, test } from './support/test';

test('a visitor signs up to use a ready-made trip', async ({ page }) => {
  await open(page, '/itineraries');
  await page.getByRole('main').getByLabel('Search').fill('Rajasthan');
  await expect(page.getByText('1 itinerary', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View itinerary: Rajasthan Heritage' }).click();
  const heading = page.getByRole('heading', { level: 1, name: 'Rajasthan Heritage' });
  await expect(heading).toBeVisible();
  const address = page.url();
  await page.getByRole('main').getByRole('link', { name: 'Sign up' }).click();
  await page.waitForURL(/\/signup\?/);
  await isReady(page);
  await fillSignUp(page, somebody('Uma User'));
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(address);

  await page.getByLabel('Start date').fill('2031-12-30');
  await page.getByRole('button', { name: 'Use this itinerary' }).click();
  await page.waitForURL(/\/trips\/[0-9a-f-]{36}$/);
  await expect(heading).toBeVisible();
  await openTab(page, 'Cities');
  await expect(routeOf(page).nth(1)).toBeVisible();
  const count = await routeOf(page).count();
  // Its activities go with it, so the app asks first.
  await page.getByRole('button', { name: /^Remove / }).last().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await saving(page, () => page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click());
  await expect(routeOf(page)).toHaveCount(count - 1);
});

test('saved places are kept in the profile', async ({ page, db }) => {
  await haveAccount(page, db, 'Stella Saver');
  await open(page, '/explore');
  await page.getByRole('main').getByLabel('Search').fill('Kyoto');
  const save = page.getByRole('button', { name: 'Save Kyoto' });
  const answer = page.waitForResponse((response) => response.url().endsWith('/api/v1/me/saved-cities/kyoto'));
  await save.click();
  expect((await answer).ok()).toBe(true);
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('main').getByRole('link', { name: 'View saved' }).click();
  await page.waitForURL('/profile?tab=saved');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save Kyoto' })).toHaveAttribute('aria-pressed', 'true');
});

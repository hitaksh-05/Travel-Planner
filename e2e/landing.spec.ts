import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expectNoSidewaysScroll, haveAccount, isReady, logIn, open, PASSWORD } from './support/steps';
import { expect, test } from './support/test';

async function expectReadable(page: Page): Promise<void> {
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(({ finished }) => finished)));
  const { violations } = await new AxeBuilder({ page }).include('dialog, [role="dialog"]').analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(' | ')}`)).toEqual([]);
}

// Halfway through an animation, colours are fainter than they will be.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a search on the first screen leads through login to a filled-in trip', async ({ page, db, newBrowser }) => {
  const owner = await haveAccount(await newBrowser(), db, 'Sara Searcher');
  await open(page, '/');
  await page.getByLabel('Where to').selectOption('rome');
  await page.getByRole('button', { name: /^Start date/ }).click();
  const calendar = page.getByRole('dialog', { name: 'Choose dates' });
  await expectReadable(page);
  await calendar.getByRole('button', { name: 'Next month' }).click();
  await calendar.getByRole('button', { name: / 10 / }).click();
  // The second day from the keyboard.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(calendar).toHaveCount(0);
  await page.getByLabel('Budget').fill('2500');
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Plan this trip' }).click();
  await page.waitForURL(/\/login\?returnTo=/);
  await logIn(page, owner.email, PASSWORD);
  await page.waitForURL(/\/trips\/new\?city=rome&start=\d{4}-\d\d-10&end=\d{4}-\d\d-17&budget=2500$/);
  await expect(page.getByLabel('Start date')).toHaveValue(/-10$/);
  await expect(page.getByLabel('End date')).toHaveValue(/-17$/);
  await expect(page.getByLabel('Target budget')).toHaveValue('2500');
  await expect(page.getByRole('button', { name: /Remove Rome/ })).toBeVisible();
});

test('with reduced motion nothing moves, so nothing offers to pause it', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByRole('button', { name: 'Rome', exact: true }).first()).toBeVisible();
  await expect(page.locator('.hero-pause')).toBeHidden();
});

test('a city opens over the page, and Back, Escape and the cross close it', async ({ page }) => {
  await open(page, '/');
  const card = page.locator('#explore').getByRole('button', { name: 'Rome', exact: true });
  const detail = page.getByRole('dialog', { name: 'Rome' });
  const closings = [
    () => page.goBack(),
    () => page.keyboard.press('Escape'),
    () => detail.getByRole('button', { name: 'Close' }).click(),
  ];
  for (const close of closings) {
    await card.click();
    await expect(detail.getByRole('link', { name: 'Plan this trip' })).toHaveAttribute('href', '/trips/new?city=rome');
    await expectNoSidewaysScroll(page);
    await expectReadable(page);
    await close();
    await expect(detail).toHaveCount(0);
    await expect(page).toHaveURL(/\/$/);
    await expect(card).toBeFocused();
  }
});

test('saving a city asks to log in, and comes back', async ({ page, db, newBrowser }) => {
  const owner = await haveAccount(await newBrowser(), db, 'Sam Saver');
  await open(page, '/');
  await page.getByRole('button', { name: 'Save Rome' }).click();
  await page.waitForURL('/login?returnTo=%2F');
  await logIn(page, owner.email, PASSWORD);
  await page.waitForURL('/');
  await isReady(page);
  await page.getByRole('button', { name: 'Save Rome' }).click();
  await expect(page.getByRole('button', { name: 'Save Rome' })).toHaveAttribute('aria-pressed', 'true');
});

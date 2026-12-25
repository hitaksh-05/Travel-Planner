import type { Page } from '@playwright/test';
import { haveAccount, logIn, open, send } from './support/steps';
import { SEEDED } from './support/settings';
import { expect, test } from './support/test';

async function openAsAdmin(page: Page, path: string): Promise<void> {
  await open(page, `/login?returnTo=${encodeURIComponent(path)}`);
  await logIn(page, SEEDED.admin, SEEDED.password);
  await page.waitForURL(path);
}

test('an admin features a ready-made trip and takes it out of the library', async ({ page, newBrowser }, { project }) => {
  // The two sizes run at the same time, so each has a trip of its own.
  const position = project.name === 'phone' ? 0 : 1;
  await openAsAdmin(page, '/admin/itineraries');
  const row = page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Unpublish' }) });
  const title = (await row.nth(position).getAttribute('aria-label'))!;
  const own = page.getByRole('listitem', { name: title, exact: true });
  const visitor = await newBrowser();
  const inLibrary = async () => {
    const items = await send<{ title: string }[]>(visitor, 'GET', '/api/v1/itineraries');
    return items.some((item) => item.title === title);
  };
  const wasFeatured = await own.getByRole('button', { name: 'Unfeature' }).isVisible();
  const [first, second] = wasFeatured ? ['Unfeature', 'Feature'] : ['Feature', 'Unfeature'];
  await own.getByRole('button', { name: first, exact: true }).click();
  await own.getByRole('button', { name: second, exact: true }).click();
  await expect(own.getByRole('button', { name: first, exact: true })).toBeVisible();

  expect(await inLibrary()).toBe(true);
  await own.getByRole('button', { name: 'Unpublish' }).click();
  await expect(own.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
  await expect(own).toContainText('Draft');
  expect(await inLibrary()).toBe(false);
  await own.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(own).toContainText('Published');
  expect(await inLibrary()).toBe(true);
});

test('an admin makes someone an admin and takes it back', async ({ page, newBrowser, db }) => {
  const other = await newBrowser();
  const { name, email } = await haveAccount(other, db, `Pia ${crypto.randomUUID().slice(0, 8)}`);
  await openAsAdmin(page, '/admin/users');
  const own = page.getByRole('listitem', { name });
  await expect(own).toContainText(email);

  await own.getByRole('button', { name: `Make admin: ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Make admin' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(own.getByRole('button', { name: `Remove as admin: ${name}` })).toBeVisible();
  await open(other, '/admin');
  await expect(other.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible();

  await own.getByRole('button', { name: `Remove as admin: ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove as admin' }).click();
  await expect(own.getByRole('button', { name: `Make admin: ${name}` })).toBeVisible();
  await other.goto('/admin');
  await expect(other.getByRole('heading', { name: 'Admin dashboard' })).toHaveCount(0);
  await expect(other.getByRole('heading', { level: 1 })).toContainText('wandered off route');
});

import type { TripView } from '@/lib/domain/types';
import { haveAccount, haveTrip, open, openTab, routeOf, saving, send } from './support/steps';
import { expect, test } from './support/test';

test('the assistant answers and suggests, and only a press on Apply changes the trip', async ({ page, db }) => {
  await haveAccount(page, db, 'Asta Asker');
  const { id, version } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=assistant`);
  await page.getByLabel('Your question').fill('What can we do on our free day?');
  await page.getByRole('button', { name: 'Ask' }).click();

  const chat = page.getByRole('log', { name: 'Chat' });
  await expect(chat.getByText('You have a free day in Paris. <b>Maybe</b> […]')).toBeVisible();
  await expect(chat.getByText('1 suggestion did not fit this trip and was left out.')).toBeVisible();
  await expect(chat.getByRole('link')).toHaveCount(0);
  const now = () => send<TripView>(page, 'GET', `/api/v1/trips/${id}`);
  expect((await now()).version).toBe(version);

  await saving(page, () => chat.getByRole('button', { name: /^Apply: Add “Picnic by the river” to Paris on/ }).click());
  await expect(chat.getByText('Applied')).toBeVisible();
  expect((await now()).stops[1].activities).toMatchObject([{ name: 'Picnic by the river', dayOffset: 1 }]);

  // Three nights more do not fit, so the trip's own question comes first.
  await chat.getByRole('button', { name: /^Apply: Add Tromsø/ }).click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(chat.getByText('Applied')).toHaveCount(2);

  await openTab(page, 'Cities');
  await expect(routeOf(page)).toHaveText(['Rome', 'Paris', 'London', 'Tromsø']);
  await openTab(page, 'Assistant');
  await expect(chat.getByText('Applied')).toHaveCount(2);
  await page.reload();
  await expect(page.getByLabel('Your question')).toBeVisible();
  await expect(chat.getByText('Applied')).toHaveCount(0);
});

import { haveAccount, haveTrip, open, saving, send } from './support/steps';
import { expect, test } from './support/test';
import type { InvitePreview } from '@/lib/domain/types';

test('two friends share costs in two currencies and settle up', async ({ page, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Olga Owner');
  const trip = await haveTrip(page);
  const { token } = await send<{ token: string }>(page, 'POST', `/api/v1/trips/${trip.id}/invites`, { role: 'viewer' });
  const guest = await newBrowser();
  await haveAccount(guest, db, 'Vic Guest');
  await send<InvitePreview>(guest, 'POST', '/api/v1/invites/join', { token });

  // Also a viewer can say what they paid.
  await open(guest, `/trips/${trip.id}?tab=split`);
  const costs = guest.getByRole('region', { name: 'Shared expenses' });
  await costs.getByRole('button', { name: 'Add a shared expense' }).click();
  await costs.getByLabel('What is it for?').fill('Dinner by the river with a rather long name');
  await costs.getByLabel('Amount', { exact: true }).fill('30.01');
  await saving(guest, () => costs.getByRole('button', { name: 'Add expense' }).click());

  await open(page, `/trips/${trip.id}?tab=split`);
  const mine = page.getByRole('region', { name: 'Shared expenses' });
  await mine.getByRole('button', { name: 'Add a shared expense' }).click();
  await mine.getByLabel('What is it for?').fill('Train');
  await mine.getByLabel('Amount', { exact: true }).fill('1000');
  await mine.getByLabel('Currency').selectOption('JPY');
  await mine.getByRole('radio', { name: 'By exact amounts' }).check();
  await mine.getByLabel('Share of Olga Owner (you)').fill('300');
  await mine.getByLabel('Share of Vic Guest').fill('700');
  await saving(page, () => mine.getByRole('button', { name: 'Add expense' }).click());

  const owing = page.getByRole('region', { name: 'Who owes whom' });
  await expect(owing.getByText(/^Olga Owner \(you\) pays Vic Guest €15(\.0[01])?$/)).toBeVisible();
  await expect(owing.getByText('Vic Guest pays Olga Owner (you) ¥700')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await owing.getByRole('button', { name: /^Mark as settled: Vic Guest pays/ }).click();
  await saving(page, () => page.getByRole('dialog').getByRole('button', { name: 'Mark as settled' }).click());
  await expect(owing.getByText('Vic Guest pays Olga Owner (you) ¥700')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Settled payments' }).getByText('Vic Guest paid Olga Owner (you) ¥700')).toBeVisible();
  await expect(page.getByRole('region', { name: 'History' }).getByRole('listitem')).toHaveCount(3);
});

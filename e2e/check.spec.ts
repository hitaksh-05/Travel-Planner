import { haveAccount, haveTrip, open, saving } from './support/steps';
import { expect, test } from './support/test';

test('the check finds what is wrong, leads to it, and can be told to be quiet', async ({ page, db }) => {
  await haveAccount(page, db, 'Cleo Checker');
  // May 1 is a public holiday in Italy.
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=check`);
  await expect(page.getByText(/is a public holiday in Italy/)).toBeVisible();
  await expect(page.getByText('Entry rules for France: not checked')).toBeVisible();

  const empty = page.getByRole('listitem').filter({ hasText: '1 full day in Paris has nothing planned.' });
  await saving(page, () => empty.getByRole('button', { name: 'Dismiss' }).click());
  await expect(page.getByText('Dismissed (1)')).toBeVisible();
  await expect(empty).toBeHidden();
  await page.reload();
  await page.getByText('Dismissed (1)').click();
  await saving(page, () => empty.getByRole('button', { name: 'Show again' }).click());
  await expect(page.getByText('Dismissed (1)')).toHaveCount(0);

  await empty.getByRole('link', { name: 'Plan this day' }).click();
  await expect(page.getByLabel('City', { exact: true })).toHaveValue(/.+/);
  await expect(page.getByLabel('Day', { exact: true })).toHaveValue('1');
});

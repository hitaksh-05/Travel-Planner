import { haveAccount, haveTrip, open, saving } from './support/steps';
import { expect, test } from './support/test';

test('two people become friends by a link, and one adds the other to a trip in one step', async ({ page, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Olga Owner');
  const trip = await haveTrip(page);
  const friend = await newBrowser();
  const vic = await haveAccount(friend, db, 'Vic Friend');

  await open(page, '/profile?tab=friends');
  await page.getByRole('button', { name: 'Create a friend link' }).click();
  const link = await page.getByLabel('Friend link').inputValue();

  await open(friend, link);
  await expect(friend).toHaveURL(/\/friend$/);
  await expect(friend.getByText('Olga Owner wants to be your friend.')).toBeVisible();
  await friend.getByRole('button', { name: 'Become friends' }).click();
  await friend.waitForURL('/profile?tab=friends');
  await expect(friend.getByRole('list', { name: 'My friends' })).toContainText('Olga Owner');

  await open(page, `/trips/${trip.id}?tab=group`);
  const add = page.getByRole('region', { name: 'Add friends' });
  await saving(page, () => add.getByRole('button', { name: 'Add Vic Friend' }).click());
  await expect(page.getByRole('list', { name: 'Who is on this trip' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText(vic.email)).toHaveCount(0);

  await open(friend, `/trips/${trip.id}?tab=group`);
  await friend.getByRole('button', { name: 'Leave this trip…' }).click();
  await saving(friend, () => friend.getByRole('dialog').getByRole('button', { name: 'Leave' }).click());
  await friend.waitForURL('/trips');
  await page.reload();
  await expect(add.getByText(/Vic Friend left this trip/)).toBeVisible();

  await open(page, '/profile?tab=friends');
  await page.getByRole('button', { name: 'Remove Vic Friend' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('No friends yet.')).toBeVisible();
});

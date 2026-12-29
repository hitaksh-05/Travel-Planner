import type { InvitePreview } from '@/lib/domain/types';
import { haveAccount, haveTrip, open, saving, send } from './support/steps';
import { expect, test } from './support/test';

test('three friends find a place without showing what each can spend', async ({ page, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Olga Owner');
  const trip = await haveTrip(page);
  const friends = [];
  for (const name of ['Vic Guest', 'Gia Guest']) {
    const { token } = await send<{ token: string }>(page, 'POST', `/api/v1/trips/${trip.id}/invites`, { role: 'viewer' });
    const friend = await newBrowser();
    await haveAccount(friend, db, name);
    await send<InvitePreview>(friend, 'POST', '/api/v1/invites/join', { token });
    friends.push(friend);
  }

  await open(page, `/trips/${trip.id}?tab=group`);
  const fair = page.getByRole('region', { name: 'Find a place for everyone' });
  await fair.getByLabel('Search for the starting town').fill('Jaipur');
  await fair.getByRole('button', { name: 'Start from Jaipur, Rajasthan, India' }).click();
  await fair.getByLabel('Days').fill('3');
  await saving(page, () => fair.getByRole('button', { name: 'Save start and days' }).click());

  const answer = async (who: typeof page, budget: string, wish: string) => {
    const mine = who.getByRole('region', { name: 'Find a place for everyone' });
    await mine.getByLabel('The most you can spend (EUR)').fill(budget);
    await mine.getByRole('checkbox', { name: wish }).check();
    await saving(who, () => mine.getByRole('button', { name: 'Save my answer' }).click());
  };
  await answer(page, '543.21', 'Heritage');
  for (const [i, friend] of friends.entries()) {
    await open(friend, `/trips/${trip.id}?tab=group`);
    await answer(friend, ['234.57', '123.45'][i], 'Food');
  }

  await open(page, `/trips/${trip.id}?tab=group`);
  await saving(page, () => fair.getByRole('button', { name: 'Suggest places' }).click());
  const places = fair.getByRole('list', { name: 'Suggested places' }).getByRole('listitem');
  await expect(places.first()).toContainText('per person');
  await expect(page.locator('body')).not.toContainText(/234\.57|123\.45/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const name = (await places.first().getByRole('heading').textContent())!;
  await saving(page, () => places.first().getByRole('button', { name: `Put ${name} to the vote` }).click());
  await expect(page.getByRole('list', { name: 'Ideas' })).toContainText(name);

  // Someone who is no friend of Olga's joins: what she said waits until she has seen who it is.
  const { token } = await send<{ token: string }>(page, 'POST', `/api/v1/trips/${trip.id}/invites`, { role: 'viewer' });
  const late = await newBrowser();
  await haveAccount(late, db, 'Nia New');
  await send<InvitePreview>(late, 'POST', '/api/v1/invites/join', { token });
  await open(page, `/trips/${trip.id}?tab=group`);
  await expect(fair.getByRole('list', { name: 'Your answer is combined with' })).toContainText('Nia New (not your friend)');
  await expect(fair.getByRole('alert')).toContainText('not being used');
  await saving(page, () => fair.getByRole('button', { name: 'Save my answer' }).click());
  await expect(fair.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

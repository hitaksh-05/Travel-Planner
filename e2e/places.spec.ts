import AxeBuilder from '@axe-core/playwright';
import { expectNoSidewaysScroll, haveAccount, haveTrip, open, openTab, saving } from './support/steps';
import { expect, test } from './support/test';

// The answers of Geoapify and Wikimedia come from `support/outside.mjs`.

test('a place that was looked up goes into the plan, onto the map and is not counted as free', async ({ page, db }) => {
  await haveAccount(page, db, 'Petra Places');
  const { rows } = await db.query("select key from app.cities where name = 'Tromsø'");
  const { id } = await haveTrip(page, { stops: [{ cityKey: rows[0].key, nights: 2 }] });

  await open(page, `/trips/${id}?tab=activities`);
  const museum = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Polar Museum' }) });
  await expect(museum).toContainText('price unknown');
  await expect(museum).toContainText('Opening hours: Mo-Su 11:00-17:00');
  await expect(page.getByRole('link', { name: 'Powered by Geoapify' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await saving(page, () => page.getByRole('button', { name: 'Add Polar Museum' }).click());
  await expect(museum).toContainText('In your plan');

  await openTab(page, 'Map');
  const map = page.getByRole('region', { name: 'Map of the route' });
  await expect(map.getByRole('button', { name: 'Polar Museum' })).toBeVisible();
  await expect(page.getByText('In your plan: Polar Museum')).toBeVisible();
  await expectNoSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await openTab(page, 'Day by day');
  await expect(page.getByRole('link', { name: 'Powered by Geoapify' })).toBeVisible();
  await openTab(page, 'Budget');
  await expect(page.getByText('1 activity has no price and is not included.')).toBeVisible();
});

test('opening a city finds a picture, which is shown with its author and licence', async ({ page, db }) => {
  await haveAccount(page, db, 'Pia Picture');
  await open(page, '/explore');
  await page.getByLabel('Search').fill('Tromsø');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Tromsø' }) });
  await card.getByRole('button', { name: 'Activities in Tromsø' }).click();
  await expect(card).toContainText('Harbour Church');
  const credit = card.getByRole('link', { name: 'Photo: Ana Example, CC BY-SA 4.0' });
  await expect(credit).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Town.jpg');
  await expectNoSidewaysScroll(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

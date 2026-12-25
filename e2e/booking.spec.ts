import { haveAccount, haveTrip, open } from './support/steps';
import { expect, test } from './support/test';

test('a trip links to searches on other sites, and says that the site may earn from them', async ({ page, db }) => {
  await haveAccount(page, db, 'Link Follower');
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=destinations`);

  const stay = page.getByRole('link', { name: 'Find a place to stay in Rome on Booking.com' });
  await expect(stay).toHaveAttribute('target', '_blank');
  await expect(stay).toHaveAttribute('rel', 'noopener noreferrer');
  // The test settings have an account there.
  await expect(stay).toHaveAttribute('href', /checkin=2031-05-01&checkout=2031-05-03&group_adults=2&no_rooms=1&aid=e2e-partner$/);
  await expect(page.getByRole('link', { name: /^Search travel from Rome to Paris on / })).toBeVisible();

  await page.getByRole('link', { name: 'How these links work' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Booking and search links' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('may earn a commission');
});

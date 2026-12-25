import type { TripView } from '@/lib/domain/types';
import { fillSignUp, haveAccount, haveTrip, isReady, linkIn, logIn, mailTo, open, openTab, PASSWORD, routeOf, saving, send, somebody } from './support/steps';
import { expect, test } from './support/test';

test('two people plan a trip together, and one keeps a private budget', async ({ page, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Olga Owner');
  const trip = await haveTrip(page, { endDate: '2031-05-10' });
  await open(page, `/trips/${trip.id}?tab=group`);
  const invite = page.getByRole('region', { name: 'Invite people' });
  await saving(page, () => invite.getByRole('button', { name: 'Create a link' }).click());
  const link = await invite.getByLabel('Invitation link').inputValue();

  // The guest has no account yet, and comes back to the invitation after making one.
  const guest = await newBrowser();
  const vic = somebody('Vic Guest');
  await open(guest, link);
  expect(guest.url()).not.toContain('token');
  await guest.getByRole('link', { name: 'Create a free account' }).click();
  await guest.waitForURL(/\/signup/);
  await isReady(guest);
  await fillSignUp(guest, vic);
  await guest.getByRole('main').getByRole('button', { name: 'Create account' }).click();
  await open(guest, linkIn(await mailTo(vic.email, 'Confirm your email address'), '/confirm-email'));
  await guest.getByRole('button', { name: 'Confirm email address' }).click();
  await guest.getByRole('link', { name: 'Continue' }).click();
  if (/\/login/.test(guest.url())) await logIn(guest, vic.email, PASSWORD);
  await expect(guest.getByRole('heading', { name: trip.title })).toBeVisible();
  await expect(guest.getByText('Olga Owner invites you to a trip.')).toBeVisible();
  await guest.getByRole('button', { name: 'Join this trip' }).click();
  await guest.waitForURL(`/trips/${trip.id}`);

  await open(guest, `/trips/${trip.id}?tab=group`);
  const budget = guest.getByRole('region', { name: 'My private budget' });
  await budget.getByLabel('What is it for?').fill('Surprise for Olga');
  await budget.getByLabel('Amount').fill('123.45');
  await saving(guest, () => budget.getByRole('button', { name: 'Add to my expenses' }).click());
  await expect(budget.getByText('Surprise for Olga')).toBeVisible();

  const ideas = guest.getByRole('region', { name: 'Ideas' });
  await ideas.getByRole('button', { name: 'Suggest something' }).click();
  await ideas.getByLabel('Where?').selectOption('Paris');
  await ideas.getByLabel('What would you like to do?').fill('Picnic by the river');
  await saving(guest, () => ideas.getByRole('button', { name: 'Suggest it' }).click());

  // The owner's page finds out by itself.
  await page.reload();
  await expect(page.getByRole('list', { name: 'Who is on this trip' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText(vic.email)).toHaveCount(0);
  await saving(page, () => page.getByRole('button', { name: 'Vote for Picnic by the river' }).click());
  await expect(page.getByText('2 for, 0 against')).toBeVisible();
  await saving(page, () => page.getByRole('button', { name: 'Add to the plan: Picnic by the river' }).click());
  await expect(page.getByRole('button', { name: 'Vote for Picnic by the river' })).toHaveCount(0);
  await expect(page.getByText('Surprise for Olga')).toHaveCount(0);

  // An editor's change shows on the owner's open page without loading it again.
  await openTab(page, 'Cities');
  await expect(routeOf(page)).toHaveText(['Rome', 'Paris', 'London']);
  const now = await send<TripView>(guest, 'GET', `/api/v1/trips/${trip.id}`);
  await send(guest, 'PUT', `/api/v1/trips/${trip.id}/stops/order`, { version: now.version, stopIds: now.stops.map(({ id }) => id).reverse() });
  await expect(routeOf(page)).toHaveText(['London', 'Paris', 'Rome'], { timeout: 40_000 });

  // As a viewer the guest has nothing to change, and once removed, nothing at all.
  await openTab(page, 'Group');
  await saving(page, () => page.getByLabel('What Vic Guest may do').selectOption('viewer'));
  await open(guest, `/trips/${trip.id}?tab=destinations`);
  await expect(routeOf(guest)).toHaveText(['London', 'Paris', 'Rome']);
  await expect(guest.getByRole('button', { name: /^(Remove|Drag|Move)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove Vic Guest' }).click();
  await saving(page, () => page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click());
  await expect(guest.getByText(/wandered off route/)).toBeVisible({ timeout: 40_000 });
  await guest.goto('about:blank');
  await open(guest, link);
  await expect(guest.getByRole('heading', { name: 'Invitation closed.' })).toBeVisible();
});

test('an invitation by email', async ({ page, newBrowser, db }) => {
  await haveAccount(page, db, 'Mia Mailer');
  const { id, title } = await haveTrip(page);
  const friend = await newBrowser();
  const { email } = await haveAccount(friend, db, 'Finn Friend');
  await open(page, `/trips/${id}?tab=group`);
  const invite = page.getByRole('region', { name: 'Invite people' });
  await invite.getByLabel('They').selectOption('viewer');
  await invite.getByLabel('Email address (optional)').fill(email);
  await saving(page, () => invite.getByRole('button', { name: 'Send the invitation' }).click());
  await expect(page.getByText('The invitation was sent.')).toBeVisible();
  const mail = await mailTo(email, 'You are invited to plan a trip');
  expect(mail.text).not.toContain(title);
  await open(friend, linkIn(mail, '/join'));
  await friend.getByRole('button', { name: 'Join this trip' }).click();
  await friend.waitForURL(`/trips/${id}`);
  await expect(friend.getByText(/You can view this trip/)).toBeVisible();
});

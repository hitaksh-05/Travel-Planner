import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { SplitView, TripView } from '@/lib/domain/types';
import { SEEDED } from './support/settings';
import { expectNoSidewaysScroll, haveAccount, haveTrip, isReady, logIn, open, openTab, saving, send } from './support/steps';
import { expect, test } from './support/test';

// Halfway through an animation, colours are fainter than they will be.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Checks what is on the screen now. */
async function check(page: Page, screen: string): Promise<void> {
  await test.step(`check ${screen}`, async () => {
    await expect(page.getByText('Loading…')).toHaveCount(0);
    // Buttons fade from one colour to the next.
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(({ finished }) => finished)));
    const { violations } = await new AxeBuilder({ page }).analyze();
    const faults = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(' | ')}`);
    expect.soft(faults, screen).toEqual([]);
    await expectNoSidewaysScroll(page);
  });
}

const PUBLIC_PAGES = [
  { path: '/', heading: /Plan less/ },
  { path: '/explore', heading: 'Explore destinations' },
  { path: '/itineraries', heading: 'Ready-made itineraries' },
  { path: '/itineraries/rajasthan-heritage', heading: 'Rajasthan Heritage' },
  { path: '/shared/demo', heading: 'A week in Italy' },
  { path: '/privacy', heading: 'Privacy policy' },
  { path: '/terms', heading: 'Terms of use' },
  { path: '/disclosure', heading: 'Booking and search links' },
  { path: '/nowhere', heading: /wandered off route/ },
  { path: '/login', heading: 'Welcome back.' },
  { path: '/signup', heading: 'Create account.' },
  { path: '/forgot-password', heading: 'Reset password.' },
  { path: '/reset-password#token=made-up', heading: 'New password.' },
  { path: '/reset-password', heading: 'Link incomplete.' },
  { path: '/confirm-email#token=made-up', heading: 'Confirm email.' },
  { path: '/join#token=made-up', heading: 'Join a trip.' },
  { path: '/friend#token=made-up', heading: 'Become friends.' },
];

test('pages for everyone', async ({ page, isMobile }) => {
  test.slow();
  for (const { path, heading } of PUBLIC_PAGES) {
    // Leaves the page first, because only another part after `#` would not load it.
    await page.goto('about:blank');
    await open(page, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await check(page, path);
  }
  if (!isMobile) return;
  await open(page, '/explore');
  await page.getByRole('button', { name: 'Menu' }).click();
  await check(page, 'the open menu');
});

test('forms with mistakes', async ({ page }) => {
  await open(page, '/login');
  await logIn(page, 'nobody@example.test', 'wrong-password');
  await expect(page.getByText('The email address or password is wrong.')).toBeVisible();
  await check(page, 'a refused login');
  await open(page, '/signup');
  await page.getByLabel('Full name').fill('Nina Nobody');
  await page.getByLabel('Email', { exact: true }).fill('nobody@example.test');
  await page.getByLabel('Password', { exact: true }).fill('password');
  await page.getByLabel('Repeat password').fill('password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('This password is too common.')).toBeVisible();
  await check(page, 'a refused sign-up');
});

test('pages of a traveller', async ({ page, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Vera Visible');
  const trips = [
    { path: '/dashboard', heading: 'Vera' },
    { path: '/trips', heading: 'My trips' },
  ];
  for (const { path, heading } of trips) {
    await open(page, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await check(page, `${path} without trips`);
  }
  await haveTrip(page, { title: 'Donaudampfschifffahrtsgesellschaftskapitänsmütze'.repeat(2) });
  for (const { path } of trips) {
    await open(page, path);
    await expect(page.getByText(/^Donaudampf/).first()).toBeVisible();
    await check(page, path);
  }
  await page.getByRole('button', { name: /^Delete Donau/ }).click();
  await check(page, 'the question before deleting a trip');

  await open(page, '/trips/new');
  await page.getByRole('group', { name: 'Cities to choose from' }).getByRole('button', { name: /^Rome/ }).click();
  await check(page, '/trips/new');

  await open(page, '/profile');
  await check(page, '/profile');
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await check(page, 'the question before deleting the account');
  await open(page, '/profile?tab=saved');
  await check(page, 'nothing saved yet');
  await send(page, 'PUT', '/api/v1/me/saved-cities/rome');
  await send(page, 'PUT', '/api/v1/me/saved-itineraries/rajasthan-heritage');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save Rome' })).toBeVisible();
  await check(page, '/profile?tab=saved');

  // A friend with a long name, and a link that nobody has used.
  const friend = await newBrowser();
  await haveAccount(friend, db, 'F'.repeat(90));
  const { token } = await send<{ token: string }>(page, 'POST', '/api/v1/friends/links');
  await send(friend, 'POST', '/api/v1/friends/accept', { token });
  await open(page, '/profile?tab=friends');
  await page.getByRole('button', { name: 'Create a friend link' }).click();
  await expect(page.getByLabel('Friend link')).toBeVisible();
  await check(page, '/profile?tab=friends');
  await page.getByRole('button', { name: /^Remove F/ }).click();
  await check(page, 'the question before removing a friend');
  const trip = await haveTrip(page);
  await open(page, `/trips/${trip.id}?tab=group`);
  await expect(page.getByRole('button', { name: /^Add F/ })).toBeVisible();
  await check(page, 'adding friends');
});

test('every part of a trip', async ({ page, context, newBrowser, db }) => {
  test.slow();
  await haveAccount(page, db, 'Tessa Tabs');
  const trip = await filledTrip(page);
  const at = `/trips/${trip.id}`;
  await open(page, at);
  await expect(page.getByRole('heading', { level: 1, name: trip.title })).toBeVisible();
  await check(page, 'Overview');
  await page.getByRole('button', { name: 'Edit details' }).click();
  await check(page, 'the form for details');

  await open(page, `${at}?tab=destinations`);
  await expect(page.getByRole('button', { name: 'Add Tokyo' })).toBeVisible();
  await page.getByRole('button', { name: /^Add times and cost/ }).first().click();
  await check(page, 'Cities');
  await page.getByRole('button', { name: 'Remove Rome' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check(page, 'the question before removing a city');

  await open(page, `${at}?tab=activities`);
  await expect(page.getByRole('heading', { name: 'Ideas for Rome' })).toBeVisible();
  await page.getByRole('button', { name: 'Add your own' }).click();
  await check(page, 'Add activities');

  await open(page, `${at}?tab=itinerary`);
  await expect(page.getByRole('button', { name: 'Drag Opera' })).toBeVisible();
  await check(page, 'Day by day');
  await page.getByRole('button', { name: 'Edit Opera' }).click();
  await check(page, 'the form for an activity');
  for (const view of ['List', 'Calendar']) {
    await openTab(page, view, 'Views of your days');
    await check(page, view);
  }

  await open(page, `${at}?tab=budget`);
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add an expense' }).click();
  await page.getByLabel('Category').selectOption('food');
  await page.getByText('Show as a table').click();
  await check(page, 'Budget');

  await openTab(page, 'Split');
  const split = `/api/v1/trips/${trip.id}/split`;
  const { people } = await send<SplitView>(page, 'GET', split);
  const me = people[0].id;
  await send(page, 'POST', `${split}/expenses`, {
    clientToken: crypto.randomUUID(),
    title: 'S'.repeat(120),
    amountMinor: 1_234_567_89,
    currency: 'EUR',
    paidBy: me,
    split: { kind: 'equal', personIds: [me] },
  });
  await page.reload();
  await page.getByRole('button', { name: 'Add a shared expense' }).click();
  await page.getByRole('radio', { name: 'By exact amounts' }).check();
  await page.getByLabel('Amount', { exact: true }).fill('10');
  await check(page, 'Split');

  await openTab(page, 'Map');
  await expect(page.getByRole('region', { name: 'Map of the route' }).getByRole('button', { name: '1. Rome' })).toBeVisible();
  await check(page, 'Map');

  await openTab(page, 'Check');
  await expect(page.getByRole('heading', { name: 'Will this trip work?' })).toBeVisible();
  await check(page, 'Check');

  await openTab(page, 'Assistant');
  await page.getByLabel('Your question').fill('W'.repeat(200));
  await page.getByRole('button', { name: 'Ask' }).click();
  await expect(page.getByRole('button', { name: 'Apply all' })).toBeVisible();
  await check(page, 'Assistant');

  await openTab(page, 'Group');
  const group = `/api/v1/trips/${trip.id}`;
  await send(page, 'POST', `${group}/ideas`, { cityKey: 'rome', name: 'W'.repeat(120), note: 'N'.repeat(300) });
  await send(page, 'POST', `${group}/ideas`, { cityKey: 'tokyo' });
  await send(page, 'POST', `${group}/my-budget/expenses`, { currency: 'EUR', title: 'M'.repeat(120), amountMinor: 1_234_567_89 });
  await send(page, 'PUT', `${group}/my-budget`, { currency: 'EUR', targetMinor: 100 });
  const { token } = await send<{ token: string }>(page, 'POST', `${group}/invites`, { role: 'editor' });
  const guest = await newBrowser();
  await haveAccount(guest, db, 'G'.repeat(90));
  await open(guest, `/join#token=${token}`);
  await expect(guest.getByRole('button', { name: 'Join this trip' })).toBeVisible();
  await check(guest, 'an invitation');
  await guest.getByRole('button', { name: 'Join this trip' }).click();
  await guest.waitForURL(at);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Remove G/ })).toBeVisible();
  await page.getByRole('button', { name: 'Create a link' }).click();
  await expect(page.getByLabel('Invitation link')).toBeVisible();
  await page.getByRole('button', { name: 'Suggest something' }).click();
  await check(page, 'Group');
  await openTab(guest, 'Group');
  await expect(guest.getByRole('button', { name: 'Leave this trip…' })).toBeVisible();
  await check(guest, 'Group for a guest');

  await openTab(page, 'Share');
  await page.getByRole('button', { name: 'Share this trip' }).click();
  await check(page, 'the question before sharing');
  await saving(page, () => page.getByRole('button', { name: 'Create the link' }).click());
  await expect(page.getByLabel('Link to this trip')).toBeVisible();
  await check(page, 'Share');
  await open(page, new URL(await page.getByLabel('Link to this trip').inputValue()).pathname);
  await check(page, 'the shared page');

  // A second tab makes the first one out of date.
  await open(page, `${at}?tab=destinations`);
  await expect(page.getByRole('button', { name: 'Drag Rome' })).toBeVisible();
  const other = await context.newPage();
  await open(other, `${at}?tab=destinations`);
  await saving(other, () => other.getByRole('button', { name: 'Move Paris up' }).click());
  await page.getByRole('button', { name: 'Move Paris down' }).click();
  await expect(page.getByText('This trip was changed somewhere else')).toBeVisible();
  await check(page, 'a change that needs another look');
});

/** With something in every part, and names that are hard to fit. */
async function filledTrip(page: Page): Promise<TripView> {
  let trip = await haveTrip(page, { endDate: '2031-05-10' });
  const stops = `/api/v1/trips/${trip.id}/stops/${trip.stops[0].id}/activities`;
  const activity = { category: 'culture', durationMin: 150, costMinor: 4550, costBasis: 'person', note: 'Row 4' };
  for (const [name, dayOffset, startTime] of [['Opera', 0, '19:30'], ['W'.repeat(120), 1, null], ['Market', null, null]]) {
    trip = await send(page, 'POST', stops, { version: trip.version, name, dayOffset, startTime, ...activity });
  }
  return send(page, 'POST', `/api/v1/trips/${trip.id}/expenses`, {
    version: trip.version, title: 'M'.repeat(120), category: 'transport', amountMinor: 1_234_567_89, date: null,
  });
}

test('pages of an admin', async ({ page }) => {
  test.slow();
  await open(page, '/login');
  await logIn(page, SEEDED.admin, SEEDED.password);
  await page.waitForURL('/dashboard');
  await open(page, '/admin');
  await expect(page.getByText('With a confirmed address')).toBeVisible();
  await check(page, '/admin');
  await open(page, '/admin/users');
  // The newest accounts come first, so which ones these are depends on the other tests.
  await expect(page.getByRole('region', { name: 'Users' }).getByRole('listitem').first()).toBeVisible();
  await check(page, '/admin/users');
  await page.getByRole('button', { name: /^(Make|Remove as) admin: / }).first().click();
  await check(page, 'the question before changing a role');
  for (const { path, add } of [
    { path: '/admin/cities', add: 'Add a city' },
    { path: '/admin/itineraries', add: 'Add a ready-made trip' },
  ]) {
    await open(page, path);
    await expect(page.getByRole('button', { name: /^Edit / }).first()).toBeVisible();
    await check(page, path);
    await page.getByRole('button', { name: /^Edit / }).first().click();
    await check(page, `${path}: the form to change one`);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: add }).click();
    await isReady(page);
    await check(page, `${path}: the form for a new one`);
  }
});

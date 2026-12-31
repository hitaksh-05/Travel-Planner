import type { Page } from '@playwright/test';
import type { TripView } from '@/lib/domain/types';
import {
  addCity, expectNoSidewaysScroll, fillSignUp, haveAccount, haveTrip, isReady, linkIn, mailTo, open, openTab, routeOf,
  saving, send, somebody, tripIdOf,
} from './support/steps';
import { expect, test } from './support/test';

// Letters of several scripts, an emoji, and what would be a tag if it were not shown as text.
const TITLE = 'Été à 東京 🗼 رحلة <img src=x onerror=alert(1)>';
const NOTE = 'Private-note-4711';
const EXPENSE = 'Private-expense-4712';

test('a trip from signing up to a copy made by someone else', async ({ page, newBrowser }) => {
  test.slow();
  const owner = somebody('Olivia Owner');

  await test.step('sign up and confirm the address', async () => {
    await open(page, '/');
    await page.getByRole('main').getByRole('link', { name: 'Start planning' }).first().click();
    await page.waitForURL('/signup');
    await isReady(page);
    await fillSignUp(page, owner);
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('/dashboard');
    await expect(page.getByText(`Confirm your email address, ${owner.email}`)).toBeVisible();

    await open(page, linkIn(await mailTo(owner.email, 'Confirm your email address'), '/confirm-email'));
    await page.getByRole('button', { name: 'Confirm email address' }).click();
    await expect(page.getByRole('heading', { name: 'Email confirmed.' })).toBeVisible();
    expect(page.url()).not.toContain('token');
    await page.getByRole('link', { name: 'Continue' }).click();
    await page.waitForURL('/dashboard');
    await expect(page.getByText('No trips yet')).toBeVisible();
    await expect(page.getByText('Confirm your email address')).toHaveCount(0);
  });

  await test.step('create a trip', async () => {
    await page.getByRole('main').getByRole('link', { name: 'Plan a new trip' }).click();
    await page.getByLabel('Name of the trip').fill(TITLE);
    await page.getByLabel('Start date').fill('2031-05-01');
    await page.getByLabel('End date').fill('2031-05-07');
    await page.getByLabel('Travellers').fill('2');
    await page.getByLabel('Currency').selectOption('EUR');
    await page.getByLabel('Target budget').fill('98,765.43');
    await expectNoSidewaysScroll(page);
    await page.getByRole('button', { name: 'Create trip' }).click();
    await page.waitForURL(/\/trips\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
  });

  await test.step('add three cities and change their order', async () => {
    await openTab(page, 'Cities');
    await page.getByLabel('Nights there').fill('2');
    for (const city of ['Rome', 'Paris', 'London']) await addCity(page, city);
    await expect(routeOf(page)).toHaveText(['Rome', 'Paris', 'London']);
    await saving(page, () => page.getByRole('button', { name: 'Move London up' }).click());
    await saving(page, () => page.getByRole('button', { name: 'Move London up' }).click());
    await expect(routeOf(page)).toHaveText(['London', 'Rome', 'Paris']);
    await expect(page.getByRole('list', { name: 'Your route' }).getByRole('listitem').first()).toContainText('May 1 – Sat, May 3');
  });

  await test.step('enter how to get to the second city', async () => {
    const way = page.getByRole('group', { name: 'From London to Rome' });
    await expect(way).toContainText(/about .* \(rough estimate\)/);
    await saving(page, () => way.getByLabel('Travel by').selectOption('train'));
    await way.getByRole('button', { name: 'Add times and cost' }).click();
    await way.getByLabel('Departure time').fill('06:17');
    await way.getByLabel('Arrival time').fill('22:43');
    await way.getByLabel('Cost (optional)').fill('1,357.91');
    await expectNoSidewaysScroll(page);
    await saving(page, () => way.getByRole('button', { name: 'Save changes' }).click());
    // The clocks in Rome are an hour ahead.
    await expect(way).toContainText('15 hr 26 min');
    await expect(way).toContainText('€1,357.91');
  });

  await test.step('add activities', async () => {
    await openTab(page, 'Add activities');
    await page.getByLabel('City').selectOption({ label: '1. London' });
    await page.getByLabel('Day', { exact: true }).selectOption('1');
    await saving(page, () => page.getByRole('button', { name: /^Add (?!your own)/ }).first().click());
    await page.getByRole('button', { name: 'Add your own' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Dinner with Mia');
    await page.getByLabel('Start time').fill('19:30');
    await page.getByLabel('Cost', { exact: true }).fill('45.50');
    await page.getByLabel('Note').fill(NOTE);
    await saving(page, () => page.getByRole('button', { name: 'Add activity' }).click());
    await expect(page.getByRole('button', { name: 'Add your own' })).toBeVisible();
  });

  await test.step('add an expense', async () => {
    await openTab(page, 'Budget');
    await page.getByRole('button', { name: 'Add an expense' }).click();
    await page.getByLabel('What is it for?').fill(EXPENSE);
    await page.getByLabel('Amount', { exact: true }).fill('4,321.09');
    await saving(page, () => page.getByRole('button', { name: 'Add expense' }).click());
    await expect(page.getByRole('list', { name: 'Expenses' })).toContainText(EXPENSE);
  });

  await test.step('find everything again after a reload', async () => {
    await page.reload();
    const expenses = page.getByRole('list', { name: 'Expenses' });
    await expect(expenses).toContainText(EXPENSE);
    await expect(expenses).toContainText('4,321.09');
    await openTab(page, 'Cities');
    await expect(routeOf(page)).toHaveText(['London', 'Rome', 'Paris']);
    await openTab(page, 'Day by day');
    const day = page.getByRole('region', { name: /^Day 2 · / }).getByRole('listitem');
    await expect(day).toHaveCount(2);
    await expect(day.filter({ hasText: 'Dinner with Mia' })).toContainText(`19:30Dinner with MiaOther`);
    await expect(day.filter({ hasText: 'Dinner with Mia' })).toContainText(NOTE);
    await openTab(page, 'Overview');
    await expect(page.getByText('98,765.43')).toBeVisible();
  });

  const link = await test.step('publish it', async () => {
    await openTab(page, 'Share');
    await page.getByRole('button', { name: 'Share this trip' }).click();
    await saving(page, () => page.getByRole('dialog').getByRole('button', { name: 'Create the link' }).click());
    return page.getByLabel('Link to this trip').inputValue();
  });

  const visitor = await newBrowser();
  await test.step('open the link without an account', async () => {
    const seen = collectText(visitor);
    await open(visitor, link);
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(TITLE);
    await expect(visitor.getByText('Dinner with Mia')).toBeVisible();
    await expect(visitor.getByText(/^London → Rome: Train, about/)).toBeVisible();
    await expect(visitor.getByRole('link', { name: 'Sign up to copy it' })).toBeVisible();
    // No booking links there.
    await expect(visitor.getByRole('link', { name: /place to stay|Search travel|tickets and tours/ })).toHaveCount(0);
    await expectNoSidewaysScroll(visitor);

    // Everything that reached the visitor, also what the page carries but does not show.
    const plain = await visitor.request.get(link);
    const parts = await visitor.request.get(link, { headers: { RSC: '1' } });
    const all = [...(await seen()), await plain.text(), await parts.text(), await visitor.content()].join('\n');
    expect(all).toContain('Dinner with Mia');
    const trip = await send<TripView>(page, 'GET', `/api/v1/trips/${tripIdOf(page)}`);
    const me = await send<{ id: string }>(page, 'GET', '/api/v1/me');
    for (const secret of secretsOf(trip, me.id, owner.email)) expect(all, secret).not.toContain(secret);
  });

  await test.step('sign up as someone else and copy it', async () => {
    const reader = somebody('Ravi Reader');
    await visitor.getByRole('link', { name: 'Sign up to copy it' }).click();
    await visitor.waitForURL(/\/signup\?/);
    await isReady(visitor);
    await fillSignUp(visitor, reader);
    await visitor.getByRole('button', { name: 'Create account' }).click();
    await visitor.waitForURL(`${link}#copy`);
    await visitor.getByLabel('Start date').fill('2032-02-27');
    await visitor.getByRole('button', { name: 'Copy this trip' }).click();
    await visitor.waitForURL(/\/trips\/[0-9a-f-]{36}$/);
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(`${TITLE} (copy)`);
    await openTab(visitor, 'Budget');
    await expect(visitor.getByText('No expenses yet.')).toBeVisible();
    await openTab(visitor, 'Day by day');
    await expect(visitor.getByText('Dinner with Mia')).toBeVisible();
    await expect(visitor.getByText(NOTE)).toHaveCount(0);
  });

  await test.step('change the copy and not the original', async () => {
    await openTab(visitor, 'Cities');
    const way = visitor.getByRole('group', { name: 'From London to Rome' });
    await expect(way.getByLabel('Travel by')).toHaveValue('train');
    await expect(way.getByRole('button', { name: 'Add times and cost' })).toBeVisible();
    await saving(visitor, () => visitor.getByRole('button', { name: 'Remove Rome' }).click());
    await expect(routeOf(visitor)).toHaveText(['London', 'Paris']);
    await visitor.reload();
    await expect(routeOf(visitor)).toHaveText(['London', 'Paris']);
    await page.reload();
    await openTab(page, 'Cities');
    await expect(routeOf(page)).toHaveText(['London', 'Rome', 'Paris']);
  });
});

test('a trip through towns that only the big list has', async ({ page, db }) => {
  await haveAccount(page, db, 'Willa World');
  await open(page, '/trips/new');
  await page.getByLabel('Name of the trip').fill('Three small places');
  const search = page.getByLabel('Find a city');
  const choices = page.getByRole('group', { name: 'Cities to choose from' });
  await search.fill('zurich');
  await choices.getByRole('button', { name: /^Zürich/ }).click();
  await search.fill('springfield');
  await choices.getByRole('button', { name: 'Springfield Illinois, United States' }).click();
  await expect(page.getByRole('list', { name: 'Your route' }).getByRole('listitem')).toHaveCount(2);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Create trip' }).click();
  await page.waitForURL(/\/trips\/[0-9a-f-]{36}$/);

  await openTab(page, 'Cities');
  await page.getByLabel('Find a city').fill('東大阪');
  await page.getByLabel('Nights there').fill('0');
  const found = page.getByRole('list', { name: 'Cities to choose from' });
  await expect(found).toContainText('Estimate for Japan, from World Bank price data');
  await saving(page, () => found.getByRole('button', { name: /^Add Higashi/ }).first().click());
  await expect(routeOf(page)).toHaveText(['Zürich', 'Springfield', /^Higashi/]);
  await expectNoSidewaysScroll(page);
  await page.getByLabel('Find a city').fill('qqqqqq');
  await expect(page.getByText('No town found')).toBeVisible();
  await page.reload();
  await expect(routeOf(page)).toHaveText(['Zürich', 'Springfield', /^Higashi/]);
});

/** Keeps the text of every answer from the app, for a search in it. */
function collectText(page: Page): () => Promise<string[]> {
  const bodies: Promise<string>[] = [];
  page.on('response', (response) => {
    if (/html|json|x-component/.test(response.headers()['content-type'] ?? '')) bodies.push(response.text().catch(() => ''));
  });
  return () => Promise.all(bodies);
}

function secretsOf(trip: TripView, userId: string, email: string): string[] {
  return [
    NOTE,
    EXPENSE,
    '4,321.09',
    '432109',
    '98,765.43',
    '9876543',
    '06:17',
    '22:43',
    '1,357.91',
    '135791',
    email,
    userId,
    trip.id,
    ...trip.expenses.map(({ id }) => id),
    ...trip.stops.flatMap(({ id, activities }) => [id, ...activities.map((activity) => activity.id)]),
  ];
}

test('two tabs change the same trip', async ({ page, context, db }) => {
  await haveAccount(page, db, 'Tara Tabs');
  // With nights to spare, so that one more does not make the trip longer.
  const { id } = await haveTrip(page, { endDate: '2031-05-10' });
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await open(tab, `/trips/${id}?tab=destinations`);
    await expect(routeOf(tab)).toHaveText(['Rome', 'Paris', 'London']);
  }
  await saving(page, () => page.getByRole('button', { name: 'Move London up' }).click());

  await other.getByRole('button', { name: 'One more night in Rome' }).click();
  await expect(other.getByText('This trip was changed somewhere else')).toBeVisible();
  await expect(other.getByText('Rome: 3 nights')).toBeVisible();
  await expect(routeOf(other)).toHaveText(['Rome', 'London', 'Paris']);
  await saving(other, () => other.getByRole('button', { name: 'Apply my change' }).click());

  await page.reload();
  await expect(routeOf(page)).toHaveText(['Rome', 'London', 'Paris']);
  await expect(page.getByRole('spinbutton', { name: 'Nights in Rome' })).toHaveValue('3');
});

/** Comes back to a tab after so long that it loads the trip again. */
async function comeBack(page: Page): Promise<void> {
  const loaded = page.waitForResponse((response) => /\/api\/v1\/trips\/[^/]+$/.test(response.url()) && response.request().method() === 'GET');
  await page.clock.fastForward('01:00');
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  expect((await loaded).ok()).toBe(true);
}

test('a form stays open in one tab while the trip changes in another', async ({ page, context, db }) => {
  await haveAccount(page, db, 'Fay Forms');
  const { id } = await haveTrip(page);
  const other = await context.newPage();
  await page.clock.install();
  await open(page, `/trips/${id}`);
  await open(other, `/trips/${id}`);

  await test.step('a change from the other tab is not written over', async () => {
    await page.getByRole('button', { name: 'Edit details' }).click();
    await page.getByLabel('Name of the trip').fill('Name from the first tab');
    await other.getByRole('button', { name: 'Edit details' }).click();
    await other.getByLabel('Name of the trip').fill('Name from the second tab');
    await saving(other, () => other.getByRole('button', { name: 'Save changes' }).click());

    await comeBack(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Name from the second tab');
    await expect(page.getByLabel('Name of the trip')).toHaveValue('Name from the first tab');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('This trip was changed somewhere else')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Name from the second tab');
    await saving(page, () => page.getByRole('button', { name: 'Apply my change' }).click());
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Name from the first tab');
  });

  await test.step('an amount keeps the currency that it was typed in', async () => {
    await page.getByRole('button', { name: 'Edit details' }).click();
    await page.getByLabel('Target budget').fill('500');
    const { version } = await send<TripView>(other, 'GET', `/api/v1/trips/${id}`);
    await send(other, 'POST', `/api/v1/trips/${id}/currency`, { version, currency: 'JPY' });

    await comeBack(page);
    await expect(page.getByText('The trip is now in JPY')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('The currency of the trip has changed')).toBeVisible();
    expect(await send<TripView>(other, 'GET', `/api/v1/trips/${id}`)).toMatchObject({ currency: 'JPY', targetMinor: null });
    await page.getByLabel('Target budget').fill('80000');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('This trip was changed somewhere else')).toBeVisible();
    await saving(page, () => page.getByRole('button', { name: 'Apply my change' }).click());
    expect(await send<TripView>(other, 'GET', `/api/v1/trips/${id}`)).toMatchObject({ currency: 'JPY', targetMinor: 80_000 });
  });
});

test('a change that could not be saved is still there after leaving the page', async ({ page, db }) => {
  await haveAccount(page, db, 'Lea Leaves');
  const { id } = await haveTrip(page, { endDate: '2031-05-10' });
  await open(page, `/trips/${id}?tab=destinations`);
  const stops = `**/api/v1/trips/${id}/stops/*`;
  await page.route(stops, (route) => route.fulfill({ status: 429, json: { error: { code: 'RATE_LIMITED', ref: 'x' } } }));
  await page.getByRole('button', { name: 'One more night in Rome' }).click();
  await expect(page.getByText('Couldn’t save')).toBeVisible();

  await page.getByRole('link', { name: 'GlobeTrotter' }).first().click();
  await expect(page).not.toHaveURL(/\/trips\//);
  await page.goBack();
  await expect(page.getByText('Couldn’t save')).toBeVisible();
  await expect(page.getByText('Rome: 3 nights')).toBeVisible();

  await page.reload();
  await expect(page.getByText('This was not saved when you were last here')).toBeVisible();
  await page.unroute(stops);
  await saving(page, () => page.getByRole('button', { name: 'Apply my change' }).click());
  await expect(page.getByRole('spinbutton', { name: 'Nights in Rome' })).toHaveValue('3');
});

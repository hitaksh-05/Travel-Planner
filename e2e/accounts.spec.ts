import {
  expectNoSidewaysScroll, haveAccount, haveTrip, isReady, linkIn, logIn, mailTo, open, PASSWORD, saving, somebody,
} from './support/steps';
import { expect, test } from './support/test';

const NEW_PASSWORD = 'another-long-e2e-password';

test('a forgotten password is replaced through the emailed link', async ({ page, newBrowser, db }) => {
  const { email } = await haveAccount(page, db, 'Fiona Forgetful');
  const visitor = await newBrowser();
  await open(visitor, '/login?returnTo=%2Ftrips');
  await visitor.getByRole('link', { name: 'Forgot password?' }).click();
  await visitor.waitForURL(/\/forgot-password/);
  await isReady(visitor);
  await visitor.getByLabel('Email', { exact: true }).fill(email);
  await visitor.getByRole('button', { name: 'Send link' }).click();
  await expect(visitor.getByRole('heading', { name: 'Check your email.' })).toBeVisible();

  const link = linkIn(await mailTo(email, 'Reset your password'), '/reset-password');
  const change = async (tab: typeof visitor) => {
    await open(tab, link);
    await tab.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
    await tab.getByLabel('Repeat password').fill(NEW_PASSWORD);
    await tab.getByRole('button', { name: 'Save new password' }).click();
  };
  await change(visitor);
  await expect(visitor.getByRole('heading', { name: 'Password changed.' })).toBeVisible();
  await visitor.getByRole('main').getByRole('link', { name: 'Log in' }).click();
  await visitor.waitForURL(/\/login/);

  await logIn(visitor, email, PASSWORD);
  await expect(visitor.getByText('The email address or password is wrong.')).toBeVisible();
  await logIn(visitor, email, NEW_PASSWORD);
  await visitor.waitForURL('/trips');

  // Every other device is logged out, and the link works once.
  await page.goto('/trips');
  await page.waitForURL(/\/login\?returnTo=%2Ftrips/);
  await change(page);
  await expect(page.getByText('This link no longer works.')).toBeVisible();
});

test('an email address changes once the link sent to the new one is opened', async ({ page, newBrowser, db }) => {
  const { email } = await haveAccount(page, db, 'Mona Mover');
  const { email: newEmail } = somebody('Mona New');
  await open(page, '/profile');
  const form = page.locator('form').filter({ has: page.getByLabel('New email address') });
  await form.getByLabel('New email address').fill(newEmail);
  await form.getByLabel('Current password').fill(PASSWORD);
  await form.getByRole('button', { name: 'Change email address' }).click();
  await expect(page.getByText(`We sent a link to ${newEmail}.`)).toBeVisible();
  await mailTo(email, 'Your email address is being changed');
  await expect(page.getByText(`Your address is ${email}`)).toBeVisible();

  // On another device, where nobody is logged in.
  const phone = await newBrowser();
  await open(phone, linkIn(await mailTo(newEmail, 'Confirm your new email address'), '/confirm-email'));
  await phone.getByRole('button', { name: 'Confirm email address' }).click();
  await expect(phone.getByRole('heading', { name: 'Email confirmed.' })).toBeVisible();
  await phone.getByRole('link', { name: 'Continue' }).click();
  await phone.waitForURL(/\/login/);
  await logIn(phone, newEmail);
  await phone.waitForURL('/profile');
  await expect(phone.getByText(`Your address is ${newEmail}`)).toBeVisible();

  const old = await newBrowser();
  await open(old, '/login');
  await logIn(old, email);
  await expect(old.getByText('The email address or password is wrong.')).toBeVisible();
});

test('what was typed is still there after the login ended', async ({ page, context, db }) => {
  const { email } = await haveAccount(page, db, 'Sam Session');
  await test.step('in the form for a new trip', async () => {
    await open(page, '/trips/new');
    await page.getByLabel('Name of the trip').fill('Half-finished');
    await page.getByRole('group', { name: 'Cities to choose from' }).getByRole('button', { name: /^Rome/ }).click();
    await context.clearCookies();
    await page.getByRole('button', { name: 'Create trip' }).click();
    await page.waitForURL(/\/login\?/);
    await logIn(page, email);
    await page.waitForURL('/trips/new');
    await expect(page.getByLabel('Name of the trip')).toHaveValue('Half-finished');
    await expect(page.getByRole('list', { name: 'Your route' })).toContainText('Rome');
  });
  await test.step('in the form for an activity', async () => {
    const { id } = await haveTrip(page);
    await open(page, `/trips/${id}?tab=activities`);
    await page.getByRole('button', { name: 'Add your own' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Opera night');
    await context.clearCookies();
    await page.getByRole('button', { name: 'Add activity' }).click();
    await page.waitForURL(/\/login\?/);
    await logIn(page, email);
    await page.waitForURL(new RegExp(`/trips/${id}\\?tab=activities`));
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Opera night');
    await saving(page, () => page.getByRole('button', { name: 'Add activity' }).click());
    await expect(page.getByText('“Opera night” was added')).toBeVisible();
  });
});

test('log out, and delete an account', async ({ page, db, isMobile }) => {
  const { email } = await haveAccount(page, db, 'Dora Done');
  await open(page, '/dashboard');
  if (isMobile) await page.getByRole('button', { name: 'Menu' }).click();
  await expectNoSidewaysScroll(page);
  await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
  await expect(page).not.toHaveURL(/dashboard$/);

  await open(page, '/login?returnTo=%2Fprofile');
  await logIn(page, email);
  await page.waitForURL('/profile');
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await page.getByRole('dialog').getByLabel('Your password, to confirm').fill(PASSWORD);
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click();
  await expect(page).not.toHaveURL(/profile$/);
  const { rowCount } = await db.query('select from app.users where email = $1', [email]);
  expect(rowCount).toBe(0);
});

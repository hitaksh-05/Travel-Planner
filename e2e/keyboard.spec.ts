import type { Locator, Page } from '@playwright/test';
import { isReady, linkIn, mailTo, open, PASSWORD, routeOf, saving, somebody } from './support/steps';
import { expect, test } from './support/test';

/** Presses Tab until the control has the focus, and checks that one can see so. */
async function tabTo(page: Page, control: Locator): Promise<void> {
  await expect(control).toBeVisible();
  for (let presses = 0; presses < 150; presses++) {
    if (await control.evaluate((element) => element === document.activeElement)) {
      const ring = await control.evaluate((element) => {
        const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(element);
        return (outlineStyle !== 'none' && outlineWidth !== '0px') || boxShadow !== 'none';
      });
      expect(ring, `focus ring on ${control}`).toBe(true);
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reaches ${control}.`);
}

async function press(page: Page, control: Locator, key = 'Enter'): Promise<void> {
  await tabTo(page, control);
  await page.keyboard.press(key);
}

async function type(page: Page, control: Locator, text: string): Promise<void> {
  await tabTo(page, control);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(text);
}

test('the main journey with nothing but the keyboard', async ({ page, context }) => {
  test.slow();
  const { name, email } = somebody('Kay Keys');
  const main = page.getByRole('main');
  const tab = (label: string) => page.getByRole('navigation', { name: 'Parts of the trip' }).getByRole('link', { name: label, exact: true });

  await test.step('skip the menu', async () => {
    await open(page, '/explore');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(main).toBeFocused();
    await open(page, '/signup');
  });

  await test.step('sign up and confirm', async () => {
    await type(page, page.getByLabel('Full name'), name);
    await type(page, page.getByLabel('Email', { exact: true }), email);
    await type(page, page.getByLabel('Password', { exact: true }), PASSWORD);
    await type(page, page.getByLabel('Repeat password'), PASSWORD);
    await page.keyboard.press('Enter');
    await page.waitForURL('/dashboard');
    await open(page, linkIn(await mailTo(email, 'Confirm your email address'), '/confirm-email'));
    await press(page, page.getByRole('button', { name: 'Confirm email address' }));
    await press(page, page.getByRole('link', { name: 'Continue' }));
    await page.waitForURL('/dashboard');
    await isReady(page);
  });

  await test.step('create a trip', async () => {
    await press(page, main.getByRole('link', { name: 'Plan a new trip' }));
    await page.waitForURL('/trips/new');
    await type(page, page.getByLabel('Name of the trip'), 'By keyboard');
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/trips\/[0-9a-f-]{36}$/);
  });

  await test.step('add three cities', async () => {
    await press(page, tab('Cities'));
    for (const city of ['Rome', 'Paris', 'London']) {
      await type(page, page.getByLabel('Find a city'), city);
      const add = page.getByRole('button', { name: `Add ${city}`, exact: true });
      await tabTo(page, add);
      await saving(page, () => page.keyboard.press('Enter'));
      await expect(routeOf(page).last()).toHaveText(city);
      await expect(add).toBeFocused();
    }
  });

  await test.step('reorder them by dragging and with a button', async () => {
    await tabTo(page, page.getByRole('button', { name: 'Drag Rome' }));
    await page.keyboard.press('Space');
    await expect(page.getByText('Picked up Rome.')).toBeAttached();
    // The list is measured first. An arrow within those few milliseconds, which no hand manages, does nothing.
    await expect(async () => {
      await page.keyboard.press('ArrowDown');
      await expect(page.getByText('Rome is over Paris.')).toBeAttached({ timeout: 2_000 });
    }).toPass();
    await saving(page, () => page.keyboard.press('Space'));
    await expect(routeOf(page)).toHaveText(['Paris', 'Rome', 'London']);
    await tabTo(page, page.getByRole('button', { name: 'Move London up' }));
    await saving(page, () => page.keyboard.press('Enter'));
    await expect(routeOf(page)).toHaveText(['Paris', 'London', 'Rome']);
  });

  await test.step('add an activity and an expense', async () => {
    await press(page, tab('Add activities'));
    await press(page, page.getByRole('button', { name: 'Add your own' }), 'Space');
    await type(page, page.getByLabel('Name', { exact: true }), 'Walk by the river');
    await saving(page, () => page.keyboard.press('Enter'));
    await press(page, tab('Budget'));
    await press(page, page.getByRole('button', { name: 'Add an expense' }));
    await type(page, page.getByLabel('What is it for?'), 'Train');
    await type(page, page.getByLabel('Amount', { exact: true }), '120');
    await saving(page, () => page.keyboard.press('Enter'));
    await expect(page.getByRole('list', { name: 'Expenses' })).toContainText('Train');
  });

  await test.step('publish it and open the shared page', async () => {
    await press(page, tab('Share'));
    await press(page, page.getByRole('button', { name: 'Share this trip' }));
    const dialog = page.getByRole('dialog');
    await tabTo(page, dialog.getByRole('button', { name: 'Create the link' }));
    await saving(page, () => page.keyboard.press('Enter'));
    await expect(dialog).toHaveCount(0);
    const opened = context.waitForEvent('page');
    await press(page, page.getByRole('link', { name: 'Open the shared page' }));
    const shared = await opened;
    await expect(shared.getByRole('heading', { level: 1 })).toHaveText('By keyboard');
    await isReady(shared);
    await press(shared, shared.getByRole('button', { name: 'Copy this trip' }));
    await shared.waitForURL(/\/trips\/[0-9a-f-]{36}$/);
    await press(shared, shared.getByRole('navigation', { name: 'Parts of the trip' }).getByRole('link', { name: 'Cities' }));
    await tabTo(shared, shared.getByRole('button', { name: 'Remove Rome' }));
    await saving(shared, () => shared.keyboard.press('Enter'));
    await expect(routeOf(shared)).toHaveText(['Paris', 'London']);
  });
});

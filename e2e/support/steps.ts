import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import type { Client } from 'pg';
import type { TripView } from '@/lib/domain/types';
import type { ReceivedMail } from './mailServer';
import { APP_URL, MAILBOX_URL } from './settings';
import { expect } from './test';

export const PASSWORD = 'a-long-e2e-password';

export interface Person {
  name: string;
  email: string;
}

/** Someone whom no other test knows. */
export const somebody = (name: string): Person => ({
  name,
  email: `${name.split(' ')[0].toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`,
});

/** Opens a page and waits until its buttons work. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await isReady(page);
}

/** The server sends pages with buttons that do nothing until React has taken over. */
export async function isReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const main = document.querySelector('main');
    if (!main) return false;
    const controls = [main, ...document.querySelectorAll('button, input, form')];
    return controls.every((control) => Object.keys(control).some((key) => key.startsWith('__react')));
  });
}

/** What the address was sent with this subject. Waits for it. */
export async function mailTo(address: string, subject: string): Promise<ReceivedMail> {
  let found: ReceivedMail | undefined;
  await expect(async () => {
    const response = await fetch(`${MAILBOX_URL}/?to=${encodeURIComponent(address)}`);
    found = ((await response.json()) as ReceivedMail[]).findLast((mail) => mail.subject === subject);
    expect(found, `email "${subject}"`).toBeDefined();
  }).toPass();
  return found!;
}

/** The address in an email that leads to this page. */
export function linkIn({ text }: ReceivedMail, path: string): string {
  const link = text.match(/https?:\S+/g)?.find((each) => new URL(each).pathname === path);
  if (!link) throw new Error(`The email has no link to ${path}.`);
  return link;
}

/** Fills in the sign-up form, which has to be open. */
export async function fillSignUp(page: Page, { name, email }: Person): Promise<void> {
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repeat password').fill(PASSWORD);
}

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await isReady(page);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
}

/** Makes an account without the forms, for tests that are about something else. */
export async function haveAccount(page: Page, db: Client, name: string): Promise<Person> {
  const person = somebody(name);
  await send(page, 'POST', '/api/auth/sign-up/email', { ...person, password: PASSWORD });
  await db.query('update app.users set email_verified = true where email = $1', [person.email]);
  return person;
}

interface TripStart {
  title?: string;
  startDate?: string;
  endDate?: string;
  stops?: { cityKey: string; nights: number }[];
}

/** Makes a trip without the form. */
export async function haveTrip(page: Page, start: TripStart = {}): Promise<TripView> {
  return send(page, 'POST', '/api/v1/trips', {
    title: 'Three cities',
    startDate: '2031-05-01',
    endDate: '2031-05-07',
    travellers: 2,
    currency: 'EUR',
    targetMinor: null,
    note: '',
    coverUrl: null,
    stops: [
      { cityKey: 'rome', nights: 2 },
      { cityKey: 'paris', nights: 2 },
      { cityKey: 'london', nights: 2 },
    ],
    clientToken: randomUUID(),
    ...start,
  });
}

/** Asks the server as the person who is logged in on this page. */
export async function send<T>(page: Page, method: string, path: string, data?: unknown): Promise<T> {
  const response = await page.request.fetch(path, { method, data, headers: { Origin: APP_URL } });
  expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as T;
}

export const tripIdOf = (page: Page): string => new URL(page.url()).pathname.split('/')[2];

/** Goes to a part of the open trip, or of its days. */
export async function openTab(page: Page, name: string, parts = 'Parts of the trip'): Promise<void> {
  const tab = page.getByRole('navigation', { name: parts }).getByRole('link', { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

/** Does something that changes a trip and waits until the server has saved it. */
export async function saving(page: Page, change: () => Promise<unknown>): Promise<void> {
  const answer = page.waitForResponse(
    (response) => response.url().includes('/api/v1/trips/') && response.request().method() !== 'GET',
  );
  await change();
  expect((await answer).ok()).toBe(true);
}

/** The cities of the route, from first to last. Only on the "Cities" part. */
export const routeOf = (page: Page): Locator => page.getByRole('list', { name: 'Your route' }).getByRole('heading');

/** The first one of that name. The button also says where the town is if there are more. */
export const addButton = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: new RegExp(`^Add ${name}(,|$)`) }).first();

export async function addCity(page: Page, name: string): Promise<void> {
  await page.getByLabel('Find a city').fill(name);
  await saving(page, () => addButton(page, name).click());
  await expect(routeOf(page).last()).toHaveText(name);
}

/** Phones clip what sticks out, so this looks at how wide the content is and not at whether it scrolls. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect.soft(width, `width of ${page.url()}`).toBeLessThanOrEqual(page.viewportSize()!.width);
}

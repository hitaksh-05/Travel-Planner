import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { Client } from 'pg';
import { APP_URL, DATABASE_URL } from './settings';

export { expect };

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkmP+/HgAFhAJ/wlseKgAAAABJRU5ErkJggg==', 'base64');

interface Fixtures {
  /** For questions that the app has no page for. */
  db: Client;
  /** Another browser of its own, such as that of a second person. */
  newBrowser(): Promise<Page>;
  /** Errors in browsers. Any fails the test. */
  complaints: string[];
}

export const test = base.extend<Fixtures>({
  db: [
    async ({}, provide) => {
      const db = new Client({ connectionString: DATABASE_URL });
      await db.connect();
      // Every test comes from the same address and would soon be held back.
      await db.query('delete from app.rate_limits');
      await db.query('delete from app.email_usage');
      await provide(db);
      await db.end();
    },
    { auto: true },
  ],
  complaints: async ({}, provide) => {
    const complaints: string[] = [];
    await provide(complaints);
    expect(complaints, 'errors in the browser').toEqual([]);
  },
  context: async ({ context, complaints }, provide) => {
    await prepare(context, complaints);
    await provide(context);
  },
  newBrowser: async ({ browser, complaints }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext();
      contexts.push(context);
      await prepare(context, complaints);
      return context.newPage();
    });
    for (const context of contexts) await context.close();
  },
});

/** Keeps pictures and maps from other sites out, so that tests do not depend on them. */
async function prepare(context: BrowserContext, complaints: string[]): Promise<void> {
  await context.route(
    (url) => url.origin !== APP_URL,
    (route) =>
      route.request().resourceType() === 'image'
        ? route.fulfill({ contentType: 'image/png', body: PIXEL })
        : route.abort(),
  );
  context.on('weberror', (error) => complaints.push(error.error().message));
  context.on('console', (message) => {
    // The browser itself notes every refusal, such as 401 for a visitor who is not logged in.
    const isRefusal = /^Failed to load resource: .* status of 4\d\d/.test(message.text());
    if (message.type() === 'error' && !isRefusal) complaints.push(`${message.text()} (${message.location().url})`);
  });
}

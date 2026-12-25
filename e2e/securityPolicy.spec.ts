import { haveAccount, haveTrip, open, openTab } from './support/steps';
import { expect, test } from './support/test';

// Every other browser test runs with the policy too, and fails on any violation,
// because browsers note those as errors. These cover what the others might miss.

test('the turning globe, the map and the charts work under the policy', async ({ page, db }) => {
  await open(page, '/');
  // It is loaded only once it is near the screen.
  await page.locator('.globe-section').scrollIntoViewIfNeeded();
  await expect(page.locator('.globe-section canvas')).toBeVisible({ timeout: 30_000 });

  await haveAccount(page, db, 'Paula Policy');
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=map`);
  const loadedTiles = () =>
    page.locator('img.leaflet-tile').evaluateAll((tiles) => tiles.filter((tile) => (tile as HTMLImageElement).naturalWidth > 0).length);
  await expect.poll(loadedTiles).toBeGreaterThan(0);
  await openTab(page, 'Budget');
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
});

test('the policy stops scripts, connections, frames and forms to other sites', async ({ page, complaints }) => {
  await open(page, '/');
  const stopped = await page.evaluate(async () => {
    const found = new Set<string>();
    document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) => found.add(effectiveDirective));
    const elsewhere = 'https://elsewhere.example.test/';
    const add = (name: string, address: string) => {
      const element = document.createElement(name);
      element.setAttribute(address, elsewhere);
      document.body.append(element);
      return element;
    };
    add('script', 'src');
    add('iframe', 'src');
    (add('form', 'action') as HTMLFormElement).submit();
    await fetch(elsewhere).catch(() => {});
    await new Promise((done) => setTimeout(done, 500));
    return [...found].sort();
  });
  expect(stopped).toEqual(['connect-src', 'form-action', 'frame-src', 'script-src-elem']);
  // Proves that the other tests would notice, too.
  expect(complaints.filter((text) => text.includes('Content Security Policy')).length).toBeGreaterThanOrEqual(4);
  complaints.length = 0;
});

test('every kind of answer has the headers, and pages with a secret name no site to others', async ({ request }) => {
  for (const path of ['/', '/privacy', '/shared/demo', '/nowhere', '/api/v1/cities']) {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy'], path).toContain("default-src 'self'");
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
  }
  expect((await request.get('/reset-password')).headers()['referrer-policy']).toBe('no-referrer');
});

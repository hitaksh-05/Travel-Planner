import type { Page } from '@playwright/test';
import { APP_URL } from './support/settings';
import { expectNoSidewaysScroll, haveAccount, haveTrip, isReady, open } from './support/steps';
import { expect, test } from './support/test';

/** Everything that the browser was sent for the page: the document and its scripts. */
async function sent(page: Page, path: string): Promise<string> {
  // These requests are not the browser's own, so they have to say what it asks for.
  const read = async (from: string) => (await page.request.get(from, { headers: { 'accept-language': 'fr-FR' } })).text();
  const html = await read(path);
  const scripts = [...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map((match) => read(match[1]));
  return [html, ...(await Promise.all(scripts))].join('\n');
}

test.describe('a browser that asks for French', () => {
  test.use({ locale: 'fr-FR' });

  test('gets French only, and can choose another language', async ({ page }) => {
    await open(page, '/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByRole('heading', { level: 1, name: 'Content de vous revoir.' })).toBeVisible();
    await expect(page).toHaveTitle('Se connecter | GlobeTrotter');
    const french = await sent(page, '/login');
    expect(french).toContain('Content de vous revoir.');
    for (const other of ['Welcome back.', 'Te damos la bienvenida.', 'वापसी पर स्वागत है।']) expect(french).not.toContain(other);

    const menu = page.getByRole('button', { name: 'Menu' });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('combobox', { name: 'Langue' }).selectOption('es');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await isReady(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Te damos la bienvenida.' })).toBeVisible();
    // The choice stays, and beats what the browser asks for.
    await open(page, '/privacy');
    await expect(page.getByText('Este texto solo está disponible en inglés.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  });
});

for (const { language, zoomIn, pages } of [
  { language: 'es', zoomIn: 'Acercar', pages: ['Explorar destinos', 'Itinerarios listos', 'Panel', 'Mis viajes', 'Crear un viaje'] },
  { language: 'fr', zoomIn: 'Zoom avant', pages: ['Explorer les destinations', 'Itinéraires prêts à l’emploi', 'Tableau de bord', 'Mes voyages', 'Créer un voyage'] },
  { language: 'hi', zoomIn: 'ज़ूम इन', pages: ['गंतव्य खोजें', 'तैयार यात्रा-क्रम', 'डैशबोर्ड', 'मेरी यात्राएँ', 'यात्रा बनाएँ'] },
]) {
  test(`pages fit and work in ${language}`, async ({ page, db }) => {
    test.slow();
    await haveAccount(page, db, 'Polly Glot');
    const { id } = await haveTrip(page);
    // The header of an administrator has the most to hold.
    await db.query("update app.users set role = 'admin' where name = 'Polly Glot'");
    await page.context().addCookies([{ name: 'locale', value: language, url: APP_URL }]);
    const headings = ['/explore', '/itineraries', '/dashboard', '/trips', '/trips/new'].map((path, i) => ({ path, name: pages[i] }));
    for (const { path, name } of headings) {
      await open(page, path);
      await expect(page.getByRole('heading', { level: 1, name: path === '/dashboard' ? /./ : name })).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
    const tabs = ['overview', 'destinations', 'activities', 'itinerary', 'budget', 'split', 'map', 'check', 'group', 'assistant', 'share'];
    for (const path of ['/', '/profile', '/profile?tab=friends', '/admin', '/signup', '/shared/demo', ...tabs.map((tab) => `/trips/${id}?tab=${tab}`)]) {
      await open(page, path);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page);
      // Longer words must not push what is in the header out of its line.
      const bottoms = await page.locator('header.site-header :is(a, button, select):visible').evaluateAll((all) => all.map((each) => each.getBoundingClientRect().bottom));
      expect(Math.max(0, ...bottoms), `header of ${path}`).toBeLessThanOrEqual(64);
      if (path.endsWith('=map')) await expect(page.getByRole('button', { name: zoomIn })).toBeVisible();
    }
  });
}

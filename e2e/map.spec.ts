import { haveAccount, haveTrip, open } from './support/steps';
import { expect, test } from './support/test';

test('the whole route is in the picture of the map, also after the window changes its shape', async ({ page, db }) => {
  await haveAccount(page, db, 'Max Mapper');
  const { id } = await haveTrip(page);
  await open(page, `/trips/${id}?tab=map`);
  const map = page.getByRole('region', { name: 'Map of the route' });
  const expectWholeRoute = () =>
    expect(async () => {
      const outer = (await map.boundingBox())!;
      for (const name of ['1. Rome', '2. Paris', '3. London']) {
        const inner = (await map.getByRole('button', { name }).boundingBox())!;
        expect(inner.x).toBeGreaterThan(outer.x);
        expect(inner.y).toBeGreaterThan(outer.y);
        expect(inner.x + inner.width).toBeLessThan(outer.x + outer.width);
        expect(inner.y + inner.height).toBeLessThan(outer.y + outer.height);
      }
    }).toPass({ timeout: 5_000 });
  await expectWholeRoute();
  await page.setViewportSize({ width: 740, height: 360 });
  await expectWholeRoute();
});

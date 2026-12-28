import { gzipSync } from 'node:zlib';
import { haveAccount, haveTrip } from './support/steps';
import { expect, test } from './support/test';

/** In KB, compressed. The parts of a trip have most to do. */
const LIMIT = 183;
const TRIP_LIMIT = 198;

test('pages load little script at first', async ({ page, db }, { project }) => {
  test.skip(project.name === 'phone', 'The same at every size.');
  await haveAccount(page, db, 'Size Checker');
  const { id } = await haveTrip(page);
  const read = async (path: string) => (await page.request.get(path)).body();
  /** What the page asks for at once, without the part that only browsers from before modules load. */
  const sizeOf = async (path: string) => {
    const tags = (await read(path)).toString().match(/<script[^>]* src="[^"]+"[^>]*>/g) ?? [];
    const files = new Set(tags.filter((tag) => !/ nomodule/i.test(tag)).map((tag) => tag.match(/ src="([^"]+)"/)![1]));
    expect(files.size, path).toBeGreaterThan(0);
    let size = 0;
    for (const file of files) size += gzipSync(await read(file)).length;
    return size / 1024;
  };
  const paths = [
    '/', '/explore', '/login', '/signup', '/join', '/friend', '/itineraries', '/itineraries/rajasthan-heritage', '/shared/demo', '/privacy',
    '/dashboard', '/trips', '/trips/new', '/profile',
  ];
  for (const path of paths) expect.soft(await sizeOf(path), path).toBeLessThan(LIMIT);
  expect(await sizeOf(`/trips/${id}`), 'a trip').toBeLessThan(TRIP_LIMIT);
});

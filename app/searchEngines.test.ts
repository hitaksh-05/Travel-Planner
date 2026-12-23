import { expect, it } from 'vitest';
import { PROTECTED_PAGES } from '@/lib/domain/pages';
import robots from './robots';
import sitemap from './sitemap';

it('search engines are sent to the public pages of this site only', () => {
  const urls = sitemap().map(({ url }) => new URL(url));
  expect(new Set(urls.map(({ origin }) => origin))).toEqual(new Set(['http://localhost:3000']));
  const paths = urls.map(({ pathname }) => pathname);
  expect(paths).toEqual(expect.arrayContaining(['/', '/explore', '/itineraries', '/privacy', '/terms']));
  for (const page of PROTECTED_PAGES) expect(paths).not.toContain(page);

  expect(robots().sitemap).toBe('http://localhost:3000/sitemap.xml');
  expect(robots().rules).toMatchObject({ disallow: ['/api/', ...PROTECTED_PAGES] });
});

import type { MetadataRoute } from 'next';
import { env } from '@/lib/server/env';

/** The address is a setting of the running server, not of the build. */
export const dynamic = 'force-dynamic';

const PUBLIC_PAGES = ['/', '/explore', '/itineraries', '/login', '/signup', '/privacy', '/terms', '/disclosure'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((page) => ({ url: new URL(page, env().APP_URL).href }));
}

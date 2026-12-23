import type { MetadataRoute } from 'next';
import { PROTECTED_PAGES } from '@/lib/domain/pages';
import { env } from '@/lib/server/env';

/** The address is a setting of the running server, not of the build. */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', ...PROTECTED_PAGES] },
    sitemap: new URL('/sitemap.xml', env().APP_URL).href,
  };
}

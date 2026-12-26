import { existsSync, readdirSync } from 'node:fs';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { LOCALES } from './lib/domain/locale';
import { securityHeaders } from './lib/server/securityHeaders';

const { SENTRY_DSN, NODE_ENV } = process.env;

// Names this build to the service worker, so that each deploy replaces it. Set once
// in the environment, which the build's other processes take over.
process.env.APP_BUILD ||= process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());

// The owner's photos, used on the landing page in place of its paintings.
const photos = ['hero', 'cities'].flatMap((folder) =>
  existsSync(`public/${folder}`)
    ? readdirSync(`public/${folder}`).filter((file) => /\.(avif|webp|jpe?g|png)$/i.test(file)).map((file) => `${folder}/${file}`)
    : [],
);

const nextConfig: NextConfig = {
  // Puts titles and `noindex` in the head for every visitor. By default only bots
  // on Next.js's own list get that, and it leaves out some chat apps.
  htmlLimitedBots: /.*/,
  poweredByHeader: false,

  // Browsers report errors with it. A DSN is no secret: it only allows sending reports.
  env: { NEXT_PUBLIC_SENTRY_DSN: SENTRY_DSN ?? '', NEXT_PUBLIC_BUILD: process.env.APP_BUILD, NEXT_PUBLIC_PHOTOS: photos.join(',') },

  headers: async () => [
    { source: '/:path*', headers: securityHeaders({ development: NODE_ENV === 'development', sentryDsn: SENTRY_DSN }) },
    // These addresses hold a secret from an email, so no other site may be told about them.
    ...['/confirm-email', '/reset-password', '/join', '/friend'].map((source) => ({
      source,
      headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
    })),
  ],
};

const withTexts = createNextIntlPlugin({
  experimental: {
    // Parses the texts while building, so that the parser is not sent to browsers. After
    // that, only texts without `{…}` and tags are still plain strings in the files.
    messages: { path: './messages', format: 'json', locales: [...LOCALES], precompile: true },
  },
});

export default withTexts(nextConfig);

import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  // Puts titles and `noindex` in the head for every visitor. By default only bots
  // on Next.js's own list get that, and it leaves out some chat apps.
  htmlLimitedBots: /.*/,

  // These addresses hold a secret from an email, so no other site may be told about them.
  headers: async () =>
    ['/confirm-email', '/reset-password'].map((source) => ({
      source,
      headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
    })),
};

const withTexts = createNextIntlPlugin({
  experimental: {
    // Parses the texts while building, so that the parser is not sent to browsers. After
    // that, only texts without `{…}` and tags are still plain strings in `en.json`.
    messages: { path: './messages', format: 'json', locales: ['en'], precompile: true },
  },
});

export default withTexts(nextConfig);

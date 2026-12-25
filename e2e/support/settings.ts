/** Where everything runs during browser tests. Nothing here is a secret. */
const APP_PORT = 3100;
export const SMTP_PORT = 3125;
const MAILBOX_PORT = 3126;

export const APP_URL = `http://localhost:${APP_PORT}`;
export const MAILBOX_URL = `http://localhost:${MAILBOX_PORT}`;

/** Emptied at the start, so its name must end in `_e2e`. Made if it is not there. */
export const DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5433/globetrotter_e2e';

/** For the app itself, which runs as in production. */
export const APP_ENV = {
  NODE_ENV: 'production',
  PORT: String(APP_PORT),
  APP_URL,
  DATABASE_URL,
  DIRECT_URL: DATABASE_URL,
  AUTH_SECRET: 'e2e-only-not-a-secret-0123456789abcdef',
  SMTP_HOST: 'localhost',
  SMTP_PORT: String(SMTP_PORT),
  SMTP_USER: 'e2e',
  SMTP_PASS: 'e2e-only-not-a-secret',
  MAIL_FROM: 'GlobeTrotter <no-reply@example.test>',
  CONTACT_EMAIL: 'contact@example.test',
  CRON_SECRET: 'e2e-only-not-a-secret',
  SENTRY_DSN: '',
  GEOAPIFY_API_KEY: 'e2e-only-not-a-key',
  BOOKING_AFFILIATE_ID: 'e2e-partner',
  GETYOURGUIDE_PARTNER_ID: '',
  ASSISTANT_BASE_URL: 'https://assistant.example.test/v1',
  ASSISTANT_API_KEY: 'e2e-only-not-a-key',
  ASSISTANT_MODEL: 'e2e',
  ASSISTANT_FALLBACK_API_KEY: '',
  ASSISTANT_DAILY_LIMIT: '',
  ASSISTANT_MINUTE_LIMIT: '',
  // Pretends to be the sites that the server asks.
  NODE_OPTIONS: '--import ./e2e/support/outside.mjs',
};

/** The people whom `scripts/seedDev.ts` adds. */
export const SEEDED = {
  password: 'local-only-password',
  admin: 'admin@example.test',
  traveller: 'traveller@example.test',
};

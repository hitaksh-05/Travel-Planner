import { defineConfig, devices } from '@playwright/test';
import { APP_ENV, APP_URL, MAILBOX_URL } from './e2e/support/settings';

// Tests the production build, so run `npm run build` first.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: APP_URL,
    locale: 'en-GB',
    timezoneId: 'Asia/Kolkata',
    trace: 'off',
    // To use a browser that is installed already.
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: [
    { command: 'npx tsx e2e/support/mailServer.ts', url: MAILBOX_URL, reuseExistingServer: false },
    {
      command: 'npx tsx e2e/support/prepareDatabase.ts && NODE_ENV=development npx tsx scripts/seedDev.ts && npx next start',
      url: `${APP_URL}/api/v1/health`,
      env: APP_ENV,
      reuseExistingServer: false,
    },
  ],
});

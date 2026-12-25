import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

// Tests empty the database, so they only ever use TEST_DATABASE_URL.
const envFile = fileURLToPath(new URL('.env.local', import.meta.url));
const local = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ||
  local.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/globetrotter_test';

const exclude = [...configDefaults.exclude, 'e2e/**', '.next/**'];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    // Tests of components are `.test.tsx` and get a pretend browser.
    projects: [
      { extends: true, test: { name: 'server', include: ['**/*.test.ts'], exclude, setupFiles: ['lib/client/testTexts.ts'] } },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['**/*.test.tsx'],
          exclude,
          environment: 'jsdom',
          environmentOptions: { jsdom: { url: 'http://localhost:3000/' } },
          setupFiles: ['lib/client/testSetup.ts', 'lib/client/testTexts.ts'],
        },
      },
    ],
    // Test files share one database.
    fileParallelism: false,
    // Fake values, the same on every computer.
    env: {
      DATABASE_URL: testDatabaseUrl,
      DIRECT_URL: testDatabaseUrl,
      APP_URL: 'http://localhost:3000',
      AUTH_SECRET: 'test-only-not-a-secret-0123456789abcdef',
      MAIL_FROM: 'no-reply@example.test',
      CONTACT_EMAIL: 'contact@example.test',
      CRON_SECRET: 'test-only-cron-secret',
      // Real keys on this computer must not be used.
      GEOAPIFY_API_KEY: '',
      ASSISTANT_API_KEY: '',
      ASSISTANT_FALLBACK_API_KEY: '',
      ASSISTANT_DAILY_LIMIT: '',
      ASSISTANT_MINUTE_LIMIT: '',
    },
  },
});

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/server/db/schema.ts',
  out: './lib/server/db/migrations',
  schemaFilter: ['app'],
  // The same as in client.ts.
  casing: 'snake_case',
});

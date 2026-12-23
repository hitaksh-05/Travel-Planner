import { makeAdmin } from '@/lib/server/auth/admin';
import { createDb } from '@/lib/server/db/client';

async function main(): Promise<void> {
  const [email, ...rest] = process.argv.slice(2);
  if (!email || rest.length > 0) throw new Error('Usage: npm run make-admin -- <email>');
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error('Missing environment variable: DIRECT_URL. See .env.example.');
  const db = createDb(url, 1);
  try {
    await makeAdmin(db, email);
    console.log(`${email} is an admin now.`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

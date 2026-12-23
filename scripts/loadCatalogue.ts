import { loadCatalogue } from '@/lib/server/catalogue/load';
import { createDb } from '@/lib/server/db/client';

async function main(): Promise<void> {
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error('Missing environment variable: DIRECT_URL. See .env.example.');
  const db = createDb(url, 1);
  try {
    await loadCatalogue(db);
    console.log('Catalogue is up to date.');
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

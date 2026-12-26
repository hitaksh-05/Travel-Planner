import { describe, expect, it } from 'vitest';
import { GET } from './route';

const page = async (path: string, cookie: string) =>
  (await GET(new Request(`http://localhost:3000${path}`, { headers: { cookie, 'accept-language': 'en-GB' } }))).text();

describe('the page without a connection', () => {
  it('is in the chosen language where none is named', async () => {
    expect(await page('/offline', 'locale=hi')).toContain('<html lang="hi">');
  });

  it('is in the language of the page that asked for it', async () => {
    expect(await page('/offline?lang=fr', 'locale=hi')).toContain('<html lang="fr">');
  });
});

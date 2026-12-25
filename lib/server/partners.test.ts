import { afterEach, expect, it, vi } from 'vitest';
import { loadEnv } from './env';

const base = {
  DATABASE_URL: 'x', DIRECT_URL: 'x', APP_URL: 'https://example.test', AUTH_SECRET: 'x'.repeat(32),
  MAIL_FROM: 'x', CONTACT_EMAIL: 'contact@example.test',
};
afterEach(() => vi.unstubAllEnvs());

it('takes partner ids that are plain, and refuses others', () => {
  expect(loadEnv({ ...base, BOOKING_AFFILIATE_ID: '123', GETYOURGUIDE_PARTNER_ID: '' })).toMatchObject({ BOOKING_AFFILIATE_ID: '123' });
  expect(() => loadEnv({ ...base, GETYOURGUIDE_PARTNER_ID: 'a b&c' })).toThrow('GETYOURGUIDE_PARTNER_ID');
});

import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://localhost/app',
  DIRECT_URL: 'postgresql://localhost/app',
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'x'.repeat(32),
  MAIL_FROM: 'GlobeTrotter <no-reply@example.test>',
  CONTACT_EMAIL: 'contact@example.test',
};
const production = {
  ...base,
  NODE_ENV: 'production',
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_USER: 'user',
  SMTP_PASS: 'pass',
  CRON_SECRET: 'cron',
};

function failure(source: Record<string, string | undefined>): string {
  try {
    loadEnv(source);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('loadEnv accepted the values');
}

describe('loadEnv', () => {
  it('names every missing value at once', () => {
    const message = failure({});
    for (const name of Object.keys(base)) expect(message).toContain(name);
    expect(message).not.toContain('SMTP_HOST');
  });

  it('does without a key for places', () => {
    expect(loadEnv({ ...production, GEOAPIFY_API_KEY: '' }).GEOAPIFY_API_KEY).toBeUndefined();
  });

  it('counts an empty value as missing', () => {
    expect(failure({ ...base, AUTH_SECRET: '' })).toContain('AUTH_SECRET');
  });

  it('needs email and schedule values only in production', () => {
    expect(loadEnv({ ...base, SMTP_HOST: '' }).SMTP_HOST).toBeUndefined();
    const message = failure({ ...base, NODE_ENV: 'production' });
    for (const name of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'CRON_SECRET']) {
      expect(message).toContain(name);
    }
    expect(message).not.toContain('SENTRY_DSN');
    expect(loadEnv(production).SMTP_PORT).toBe(587);
  });

  it('needs a contact address that people can write to', () => {
    expect(failure({ ...production, CONTACT_EMAIL: undefined })).toContain('CONTACT_EMAIL');
    expect(failure({ ...base, CONTACT_EMAIL: 'our office' })).toContain('CONTACT_EMAIL');
    expect(loadEnv(production).CONTACT_EMAIL).toBe('contact@example.test');
  });

  it('refuses unusable values without repeating them', () => {
    const message = failure({ ...base, APP_URL: 'not-a-url', AUTH_SECRET: 'tooshort' });
    expect(message).toContain('APP_URL');
    expect(message).toContain('AUTH_SECRET');
    expect(message).not.toContain('not-a-url');
    expect(message).not.toContain('tooshort');
  });
});

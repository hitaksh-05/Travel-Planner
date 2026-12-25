import { describe, expect, it } from 'vitest';
import { ERROR_STATUS } from '@/lib/server/errors';
import { ApiError, type ApiErrorCode } from './api';
import { errorText, fieldErrors } from './errorText';

const error = (code: string, details?: unknown, ref?: string) => new ApiError(400, code as ApiErrorCode, details, ref);
const badInput = (...issues: { path: string; code: string }[]) => error('BAD_INPUT', { issues });

describe('errorText', () => {
  it.each([...Object.keys(ERROR_STATUS), 'NETWORK'])('has text for %s', (code) => {
    const text = errorText(error(code));
    expect(text).toMatch(/^[A-Z].{10,}\.$/);
    expect(text).not.toContain(code);
    if (code !== 'INTERNAL') expect(text).not.toBe(errorText(error('INTERNAL')));
  });

  it('says how long to wait, rounded up', () => {
    const wait = (retryAfterSec: number) => errorText(error('RATE_LIMITED', { retryAfterSec }));
    expect(wait(5)).toContain('in 1 minute.');
    expect(wait(61)).toContain('in 2 minutes.');
    expect(wait(5000)).toContain('in 2 hours.');
  });

  it('names a limit', () => {
    expect(errorText(error('LIMIT_REACHED', { max: 50 }))).toContain('50');
  });

  it('gives the reference of an unexpected failure only', () => {
    expect(errorText(error('INTERNAL', undefined, 'abc-1'))).toContain('abc-1');
    expect(errorText(error('LOGIN_FAILED', undefined, 'abc-1'))).not.toContain('abc-1');
  });

  it('copes with a code it does not know, and with other errors', () => {
    expect(errorText(error('NEW_CODE'))).toBe(errorText(error('INTERNAL')));
    expect(errorText(new TypeError('x is not a function'))).toBe(errorText(error('INTERNAL')));
  });
});

describe('fieldErrors', () => {
  it('puts text beside each field, the first one if there are more', () => {
    const fields = fieldErrors(
      badInput(
        { path: 'password', code: 'too_common' },
        { path: 'name', code: 'too_small' },
        { path: 'name', code: 'invisible' },
        { path: 'email', code: 'invalid_format' },
        { path: 'photoUrl', code: 'invalid_union' },
        { path: 'travellers', code: 'something_new' },
      ),
    );
    expect(fields.password).toMatch(/too common/);
    expect(fields.name).toBe('Fill this in.');
    expect(fields.email).toMatch(/you@example.com/);
    expect(fields.photoUrl).toMatch(/https/);
    expect(fields.travellers).toBe('Check this.');
  });

  it('knows the length rules of passwords under every name', () => {
    expect(fieldErrors(badInput({ path: 'password', code: 'too_small' })).password).toMatch(/8/);
    expect(fieldErrors(badInput({ path: 'newPassword', code: 'too_big' })).newPassword).toMatch(/128/);
  });

  it('puts a taken address beside the address', () => {
    expect(fieldErrors(error('EMAIL_TAKEN')).email).toBe(errorText(error('EMAIL_TAKEN')));
  });

  it('puts a wrong current password beside whichever field asks for it', () => {
    const text = errorText(error('WRONG_PASSWORD'));
    expect(fieldErrors(error('WRONG_PASSWORD'))).toEqual({ password: text, currentPassword: text });
  });

  it('knows the fields of a list by their last name', () => {
    const fields = fieldErrors(
      badInput(
        { path: 'days.3.title', code: 'too_small' },
        { path: 'days.3.cityKey', code: 'unknown' },
        { path: 'key', code: 'invalid_format' },
        { path: 'countryCode', code: 'invalid_format' },
      ),
    );
    expect(fields['days.3.title']).toBe('Fill this in.');
    expect(fields['days.3.cityKey']).toMatch(/does not exist/);
    expect(fields.key).toMatch(/hyphens/);
    expect(fields.countryCode).toMatch(/two capital letters/);
  });

  it('is empty for everything else', () => {
    expect(fieldErrors(error('INTERNAL'))).toEqual({});
    expect(fieldErrors(error('BAD_INPUT'))).toEqual({});
    expect(fieldErrors(new Error('x'))).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { safeReturnTo } from './returnTo';

describe('safeReturnTo', () => {
  it.each(['/', '/trips/1?tab=map#day-2', '/shared/abc'])('keeps %s', (path) => {
    expect(safeReturnTo(path)).toBe(path);
  });

  // Encoded slashes are part of a page's name, not of a site's.
  it.each(['/%2f%2fevil.com', '/%5cevil.com', '/%09/evil.com', '/@evil.com', '/https://evil.com'])(
    'keeps %s on this site',
    (path) => {
      const kept = safeReturnTo(path);
      expect(kept).not.toBeNull();
      expect(new URL(kept!, 'https://site.example').origin).toBe('https://site.example');
    },
  );

  it.each([
    null,
    '',
    'trips',
    'https://evil.example/',
    'javascript:alert(1)',
    '//evil.example',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    '\\/evil.com',
    'https:',
    'https:evil.com',
    'https:/evil.com',
    ' //evil.com',
    ' /trips',
    '/\n/evil.com',
    '/\r\n/evil.com',
    '\u0000//evil.com',
    '/%2e%2e//evil.com',
    '%2f%2fevil.com',
    '/\\evil.example',
    '/\t/evil.example',
    '/x/..//evil.example',
    '/.//evil.example',
    `/${'x'.repeat(500)}`,
  ])('refuses %j', (value) => {
    expect(safeReturnTo(value)).toBeNull();
  });
});

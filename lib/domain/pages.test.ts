import { describe, expect, it } from 'vitest';
import { accountPage, isProtectedPage } from './pages';

describe('protected pages', () => {
  it.each(['/dashboard', '/trips', '/trips/new', '/trips/abc', '/profile', '/admin'])('%s needs a login', (path) => {
    expect(isProtectedPage(path)).toBe(true);
  });

  it.each(['/', '/explore', '/itineraries/x', '/shared/demo', '/login', '/tripsy', '/administration'])(
    '%s is open to everyone',
    (path) => {
      expect(isProtectedPage(path)).toBe(false);
    },
  );
});

describe('the login address', () => {
  it('carries the page to return to, with its query', () => {
    expect(accountPage('/login', '/trips/1?tab=map&day=2')).toBe('/login?returnTo=%2Ftrips%2F1%3Ftab%3Dmap%26day%3D2');
  });

  it.each([null, '//evil.com', '/\\evil.com', 'https:evil.com'])('leaves out %j', (returnTo) => {
    expect(accountPage('/signup', returnTo)).toBe('/signup');
  });
});

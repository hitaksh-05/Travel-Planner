import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { PROTECTED_PAGES } from '@/lib/domain/pages';
import { config, proxy } from './proxy';

const SITE = 'http://localhost:3000';
const visit = (path: string, cookie?: string) =>
  proxy(new NextRequest(SITE + path, { headers: cookie ? { cookie } : {} }));

describe('proxy', () => {
  it.each(PROTECTED_PAGES)('runs on %s', (page) => {
    expect(config.matcher).toContain(`${page}/:path*`);
  });

  it('leads visitors to login and keeps where they were going', () => {
    const response = visit('/trips/1?tab=map&day=2');
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(`${SITE}/login?returnTo=%2Ftrips%2F1%3Ftab%3Dmap%26day%3D2`);
  });

  it.each(['better-auth.session_token=x', '__Secure-better-auth.session_token=x'])('lets %s through', (cookie) => {
    expect(visit('/dashboard', cookie).headers.get('location')).toBeNull();
  });

  it.each(['better-auth.session_token=', 'gt_access_token=x'])('does not count %s as logged in', (cookie) => {
    expect(visit('/dashboard', cookie).status).toBe(307);
  });

  it('leaves public pages alone', () => {
    expect(visit('/shared/demo').status).toBe(200);
  });

  it.each(['/shared/%ff', '/itineraries/%E0%A4%A', '/trips/%ff'])('answers %s with 404', (path) => {
    expect(visit(path, 'better-auth.session_token=x').status).toBe(404);
  });

  it('answers the same in the form of the API', async () => {
    const response = visit('/api/v1/cities/%ff');
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND', ref: expect.any(String) } });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';

afterEach(() => vi.unstubAllGlobals());

const answer = (response: Response | Error) => {
  const fetch = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const failure = async (): Promise<ApiError> => {
  const error = await api('GET', '/api/v1/me').catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
};

describe('api', () => {
  it('sends JSON and returns the answer', async () => {
    const fetch = answer(Response.json({ ok: 1 }));
    expect(await api('POST', '/api/v1/trips', { title: 'Paris' })).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/trips',
      expect.objectContaining({
        method: 'POST',
        body: '{"title":"Paris"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('sends no body when there is none', async () => {
    const fetch = answer(Response.json(null));
    await api('POST', '/api/auth/sign-out');
    expect(fetch).toHaveBeenCalledWith('/api/auth/sign-out', expect.objectContaining({ body: undefined }));
  });

  it('throws the code, details and reference of a refusal', async () => {
    answer(Response.json({ error: { code: 'LIMIT_REACHED', details: { max: 50 }, ref: 'r' } }, { status: 409 }));
    expect(await failure()).toMatchObject({ status: 409, code: 'LIMIT_REACHED', details: { max: 50 }, ref: 'r' });
  });

  it('tells a lost connection from a refusal', async () => {
    answer(new TypeError('Failed to fetch'));
    expect(await failure()).toMatchObject({ status: 0, code: 'NETWORK' });
  });

  it.each([
    ['a page from the host', () => new Response('<h1>Bad gateway</h1>', { status: 502 })],
    ['a page instead of data', () => new Response('<h1>Hello</h1>', { status: 200 })],
    ['JSON of another shape', () => Response.json({ message: 'no' }, { status: 500 })],
  ])('copes with %s', async (_, response) => {
    answer(response());
    expect(await failure()).toMatchObject({ code: 'INTERNAL' });
  });

  it('lets a cancelled request stay a cancelled request', async () => {
    const abort = new DOMException('Aborted', 'AbortError');
    answer(abort);
    await expect(api('GET', '/api/v1/cities', undefined, AbortSignal.abort())).rejects.toBe(abort);
  });
});

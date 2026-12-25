import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { complete, hasAssistant, MAX_ANSWER_BYTES, providers } from './provider';
import { startStub, type Stub } from './stubProvider';

let stub: Stub;
beforeAll(async () => {
  stub = await startStub();
});
beforeEach(() => stub.use());
afterEach(() => {
  stub.forget();
  vi.restoreAllMocks();
});
afterAll(() => stub.stop());

const MESSAGES = [{ role: 'system' as const, content: 'Rules' }, { role: 'user' as const, content: 'Hello' }];
const ask = (timeoutMs = 2_000) => complete(providers()[0], MESSAGES, AbortSignal.timeout(timeoutMs));
const failure = (work: Promise<unknown>) => work.then(() => undefined, (error: Error) => error);

describe('the providers', () => {
  it('are those with a key, the first one first', () => {
    expect(providers().map(({ name }) => name)).toEqual(['main']);
    stub.use({ fallback: true });
    expect(providers().map(({ name }) => name)).toEqual(['main', 'fallback']);
    stub.forget();
    expect(providers()).toEqual([]);
    expect(hasAssistant()).toBe(false);
  });

  it('are asked in the usual way, with the key only in the header', async () => {
    stub.answerWith('Hi');
    expect(await ask()).toBe('Hi');
    const [{ path, authorization, body }] = stub.asked;
    expect(path).toBe('/main/v1/chat/completions');
    expect(authorization).toBe('Bearer test-main-key');
    expect(body).toMatchObject({ model: 'main-model', messages: MESSAGES, max_tokens: expect.any(Number) });
    expect(JSON.stringify(body)).not.toContain('test-main-key');
  });

  it.each([
    ['a refusal', { status: 401 }],
    ['something else than JSON', { raw: '<html>secret text</html>' }],
    ['JSON of another shape', { raw: '{"choices":[]}' }],
    ['null', { raw: 'null' }],
    ['a redirect', { location: 'http://127.0.0.1:9/' }],
    ['far too much', { raw: 'x'.repeat(MAX_ANSWER_BYTES + 1) }],
  ])('fails for %s, without repeating the key or the answer', async (_, reply) => {
    stub.answerWith(reply);
    const error = await failure(ask());
    expect(error?.name).toBe('AssistantError');
    expect(`${error?.message} ${String(error?.cause)}`).not.toMatch(/test-main-key|secret text|xxx/);
  });

  it('are not waited for longer than the signal says', async () => {
    stub.answerWith('silence');
    const started = Date.now();
    expect((await failure(ask(100)))?.message).toContain('TimeoutError');
    expect(Date.now() - started).toBeLessThan(1_500);
  });
});

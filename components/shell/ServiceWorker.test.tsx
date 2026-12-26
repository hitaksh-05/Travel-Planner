import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceWorker } from './ServiceWorker';

afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('registering the service worker', () => {
  // Another address would make a new worker, which would take over from the one in use.
  it('has one address for every language, and tells the worker the language', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_BUILD', '7');
    const register = vi.fn(async () => ({}));
    const postMessage = vi.fn();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register, ready: Promise.resolve({ active: { postMessage }, waiting: null }) } });
    render(
      <NextIntlClientProvider locale="fr" messages={{}}>
        <ServiceWorker />
      </NextIntlClientProvider>,
    );
    expect(register).toHaveBeenCalledWith('/sw.js?v=7');
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalledWith({ lang: 'fr' }));
  });
});

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Next.js needs its own router around it, which a test does not have.
vi.mock('next/navigation', async () => (await import('./testNavigation')).navigation);

// jsdom has the element but not its methods. This is the part of them that components rely on.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
  this.querySelector<HTMLElement>('[autofocus], button, input, select, textarea, a[href]')?.focus();
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};

// Not in jsdom, where nothing ever has a size.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

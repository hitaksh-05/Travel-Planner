import { screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import LandingPage from '@/app/page';
import { fakeServer, show } from '@/lib/client/testing';

vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: boolean }) => (
    <a data-prefetch={prefetch} {...props} />
  ),
}));

// A server component, which a test cannot render; `show` gives all texts anyway.
vi.mock('@/components/texts/Texts', () => ({ Texts: ({ children }: { children: ReactNode }) => children }));

it('looking at the landing page does not count as visits to the example trip', () => {
  fakeServer();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  show(<LandingPage />);
  const links = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/shared/'));
  expect(links).toHaveLength(3);
  for (const link of links) expect(link).toHaveAttribute('data-prefetch', 'false');
});

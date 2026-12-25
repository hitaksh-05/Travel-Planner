import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Partners } from '@/lib/domain/booking';
import { LegalPage } from './LegalPage';

let accounts: Partners = {};
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/lib/server/env', () => ({ env: () => ({ CONTACT_EMAIL: 'contact@example.test' }) }));
vi.mock('@/lib/server/partners', () => ({ partners: () => accounts }));

const open = async () => render(await LegalPage({ page: 'disclosure' }));

it('says what the links pass on, and claims no commission without an account', async () => {
  accounts = {};
  await open();
  expect(screen.getByText(/Only town names, dates and the number of travellers/)).toBeInTheDocument();
  expect(document.body).toHaveTextContent('This site does not earn anything from these links.');
  expect(document.body).not.toHaveTextContent(/may earn/);
});

it('says that the site may earn a commission once there is an account', async () => {
  accounts = { getYourGuide: 'AB1' };
  await open();
  expect(screen.getByText(/may earn a commission/)).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('does not earn anything');
});

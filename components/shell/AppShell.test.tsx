import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { fakeServer, ME, refused, sentTo, show, TestProviders } from '@/lib/client/testing';
import { AppShell } from './AppShell';
import { Copyright } from './Copyright';

const open = (path: string) => {
  window.history.replaceState(null, '', path);
  return show(<AppShell>page</AppShell>);
};
const bar = /Confirm your email address, ana@example.test/;

describe('the header', () => {
  it('offers visitors to log in, and shows neither choice until it is known', async () => {
    fakeServer();
    open('/explore');
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: 'My trips' })).not.toBeInTheDocument();
  });

  it('leads from the landing page to the parts of the site', async () => {
    fakeServer();
    open('/');
    expect(await screen.findByRole('link', { name: 'Start planning' })).toHaveAttribute('href', '/signup');
    for (const [name, href] of [['Explore', '/explore'], ['Build a journey', '/trips/new'], ['Sample trips', '/itineraries']]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('says when it cannot tell who is logged in, and tries again', async () => {
    let broken = true;
    fakeServer({ 'GET /api/v1/me': () => (broken ? refused('BAD_INPUT', 400) : ME) });
    open('/explore');
    expect(await screen.findByText('Your account could not be loaded.')).toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByText('Your account could not be loaded.')).not.toBeInTheDocument();
  });

  it('marks the current page, and shows Admin only to admins', async () => {
    fakeServer({}, ME);
    const { unmount } = open('/trips/t1');
    expect(await screen.findByRole('link', { name: 'My trips' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    unmount();
    fakeServer({}, { ...ME, role: 'admin' });
    open('/trips');
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('has a menu for phones that Escape closes', async () => {
    fakeServer();
    open('/explore');
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(within(menu).getByRole('link', { name: 'Explore' })).toBeInTheDocument();
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(menu).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });
});

describe('the bar for unconfirmed addresses', () => {
  const unconfirmed = { ...ME, emailConfirmed: false };

  it('sends the link again, to come back to the same page', async () => {
    const sent = fakeServer({ 'POST /api/auth/send-verification-email': () => null }, unconfirmed);
    open('/trips?q=rome');
    await screen.findByText(bar);
    await userEvent.click(screen.getByRole('button', { name: 'Send the link again' }));
    await screen.findByText(/We sent a new link to ana@example.test/);
    expect(sentTo(sent, 'POST /api/auth/send-verification-email')[0].body).toEqual({ returnTo: '/trips?q=rome' });
  });

  it('says how long to wait after too many', async () => {
    const answer = () => refused('RATE_LIMITED', 429, { retryAfterSec: 1500 });
    fakeServer({ 'POST /api/auth/send-verification-email': answer }, unconfirmed);
    open('/trips');
    await userEvent.click(await screen.findByRole('button', { name: 'Send the link again' }));
    await screen.findByText(/in 25 minutes/);
  });

  it('is not there for confirmed people', async () => {
    fakeServer({}, ME);
    open('/trips');
    await screen.findByRole('link', { name: 'My trips' });
    expect(screen.queryByText(bar)).not.toBeInTheDocument();
  });
});

it('the year in the footer is the current one, and the server leaves it to the browser', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-06-01') });
  try {
    fakeServer();
    expect(renderToString(<TestProviders><Copyright /></TestProviders>)).toMatch(/^©\s+GlobeTrotter</);
    open('/explore');
    expect(screen.getByText('© 2031 GlobeTrotter')).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it('account pages stand alone', async () => {
  const sent = fakeServer();
  open('/login');
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  expect(screen.getByRole('main')).toHaveTextContent('page');
});

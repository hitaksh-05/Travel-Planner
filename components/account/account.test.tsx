import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { ConfirmEmailForm } from './ConfirmEmailForm';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';
import { ResetPasswordForm } from './ResetPasswordForm';
import { SignupForm } from './SignupForm';

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
});

const type = (label: string, text: string) => userEvent.type(screen.getByLabelText(label), text);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('logging in', () => {
  const fill = async () => {
    await type('Email', 'ana@example.test');
    await type('Password', 'a good password');
    await press('Log in');
  };

  it.each([
    ['/trips/1?tab=map', '/trips/1?tab=map'],
    [null, '/dashboard'],
  ])('with %j to return to leads to %s', async (returnTo, next) => {
    const sent = fakeServer({ 'POST /api/auth/sign-in/email': () => ({ me: ME }) });
    show(<LoginForm returnTo={returnTo} />);
    await fill();
    await waitFor(() => expect(goTo).toHaveBeenCalledWith(next));
    expect(sentTo(sent, 'POST /api/auth/sign-in/email')[0].body).toEqual({
      email: 'ana@example.test',
      password: 'a good password',
    });
  });

  it('says that something is wrong without saying what, and keeps the form', async () => {
    fakeServer({ 'POST /api/auth/sign-in/email': () => refused('LOGIN_FAILED', 401) });
    show(<LoginForm returnTo={null} />);
    await fill();
    expect(await screen.findByRole('alert')).toHaveTextContent('The email address or password is wrong.');
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.test');
    expect(goTo).not.toHaveBeenCalled();
  });

  it('is skipped by someone who is logged in already', async () => {
    fakeServer({}, ME);
    show(<LoginForm returnTo="/trips" />);
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/trips'));
  });

  it('passes the page to return to on to the other account pages', () => {
    fakeServer();
    show(<LoginForm returnTo="/trips" />);
    expect(screen.getByRole('link', { name: 'Create one for free' })).toHaveAttribute('href', '/signup?returnTo=%2Ftrips');
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password?returnTo=%2Ftrips',
    );
  });

  it('offers no demo account', () => {
    fakeServer();
    const { container } = show(<LoginForm returnTo={null} />);
    expect(container).not.toHaveTextContent(/demo/i);
  });
});

describe('signing up', () => {
  const fill = async (repeat = 'a good password') => {
    await type('Full name', 'Ana');
    await type('Email', 'ana@example.test');
    await type('Password', 'a good password');
    await type('Repeat password', repeat);
    await press('Create account');
  };

  it('sends the page to return to along, for the email too', async () => {
    const sent = fakeServer({ 'POST /api/auth/sign-up/email': () => ({ me: ME, emailSent: true }) });
    show(<SignupForm returnTo="/shared/abc" />);
    await fill();
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/shared/abc'));
    expect(sentTo(sent, 'POST /api/auth/sign-up/email')[0].body).toEqual({
      name: 'Ana',
      email: 'ana@example.test',
      password: 'a good password',
      returnTo: '/shared/abc',
    });
  });

  it('says so when the email could not be sent, before going on', async () => {
    fakeServer({ 'POST /api/auth/sign-up/email': () => ({ me: ME, emailSent: false }) });
    show(<SignupForm returnTo={null} />);
    await fill();
    expect(await screen.findByRole('heading', { name: 'Your account is ready.' })).toHaveFocus();
    expect(goTo).not.toHaveBeenCalled();
    await press('Continue');
    expect(goTo).toHaveBeenCalledWith('/dashboard');
  });

  it('compares the passwords before sending anything', async () => {
    const sent = fakeServer();
    show(<SignupForm returnTo={null} />);
    await fill('a god password');
    await waitFor(() => expect(screen.getByLabelText('Repeat password')).toHaveFocus());
    expect(screen.getByLabelText('Repeat password')).toHaveAccessibleDescription(/not the same/);
    expect(sentTo(sent, 'POST /api/auth/sign-up/email')).toHaveLength(0);
  });

  it('puts refusals beside their fields', async () => {
    let answer = refused('EMAIL_TAKEN', 409);
    fakeServer({ 'POST /api/auth/sign-up/email': () => answer });
    show(<SignupForm returnTo={null} />);
    await fill();
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/already an account/));
    answer = refused('BAD_INPUT', 400, { issues: [{ path: 'password', code: 'too_common' }] });
    await press('Create account');
    await waitFor(() => expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/too common/));
  });
});

describe('asking for a reset', () => {
  const ask = async (email: string) => {
    show(<ForgotPasswordForm returnTo={null} />);
    await type('Email', email);
    await press('Send link');
  };

  it('says the same for any address, never whether it has an account', async () => {
    fakeServer({ 'POST /api/auth/request-password-reset': () => null });
    await ask('nobody@example.test');
    expect(await screen.findByRole('heading', { name: 'Check your email.' })).toHaveFocus();
    expect(screen.getByText(/If there is an account for nobody@example.test/)).toBeInTheDocument();
  });

  it('says when no emails can be sent', async () => {
    fakeServer({ 'POST /api/auth/request-password-reset': () => refused('EMAIL_QUOTA', 503) });
    await ask('ana@example.test');
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again tomorrow');
  });
});

const PAGES = [
  ['/reset-password', ResetPasswordForm, 'New password.'],
  ['/confirm-email', ConfirmEmailForm, 'Confirm email.'],
] as const;

describe.each(PAGES)('the emailed link to %s', (path, Form, title) => {
  it('takes the secret out of the address and keeps the rest', async () => {
    window.history.replaceState(null, '', `${path}?returnTo=%2Ftrips#token=secret`);
    fakeServer();
    show(<Form />);
    await screen.findByRole('heading', { name: title });
    expect(window.location.href).toBe(`http://localhost:3000${path}?returnTo=%2Ftrips`);
  });

  it('loads afresh when a second link is opened in the same tab', async () => {
    const reload = vi.spyOn(navigate, 'reload').mockImplementation(() => {});
    window.history.replaceState(null, '', `${path}#token=secret`);
    fakeServer();
    show(<Form />);
    await screen.findByRole('heading', { name: title });
    // Only the part after `#` differs, so the browser itself does not load the page.
    window.location.hash = 'token=second';
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it('stays usable when someone logs out in another tab', async () => {
    window.history.replaceState(null, '', `${path}#token=secret`);
    fakeServer({}, ME);
    show(<Form />);
    await screen.findByRole('heading', { name: title });
    localStorage.setItem('old', 'x');
    const other = new BroadcastChannel('session');
    other.postMessage('logged-out');
    await waitFor(() => expect(localStorage).toHaveLength(0));
    other.close();
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
  });

  it('is not used up by opening it, as mail scanners do', async () => {
    window.history.replaceState(null, '', `${path}#token=secret`);
    const sent = fakeServer();
    show(<Form />);
    await screen.findByRole('heading', { name: title });
    expect(sent.filter(({ method }) => method !== 'GET')).toHaveLength(0);
    expect(sent.map((request) => JSON.stringify(request)).join()).not.toContain('secret');
  });

  it('explains when the secret is missing', async () => {
    window.history.replaceState(null, '', path);
    fakeServer();
    show(<Form />);
    expect(await screen.findByRole('heading', { name: 'Link incomplete.' })).toBeInTheDocument();
  });

  it('never leads to another site', async () => {
    window.history.replaceState(null, '', `${path}?returnTo=%2F%2Fevil.com#token=secret`);
    fakeServer({ 'POST /api/auth/verify-email': () => null, 'POST /api/auth/reset-password': () => null });
    show(<Form />);
    await screen.findByRole('heading', { name: title });
    if (screen.queryByLabelText('New password')) {
      await type('New password', 'a good password');
      await type('Repeat password', 'a good password');
    }
    await userEvent.click(screen.getByRole('button'));
    const link = await screen.findByRole('link');
    expect(link).toHaveAttribute('href', path === '/confirm-email' ? '/dashboard' : '/login');
  });
});

it('a reset sends the new password with the secret', async () => {
  window.history.replaceState(null, '', '/reset-password?returnTo=%2Ftrips#token=secret');
  const sent = fakeServer({ 'POST /api/auth/reset-password': () => null });
  show(<ResetPasswordForm />);
  await screen.findByLabelText('New password');
  await type('New password', 'a good password');
  await type('Repeat password', 'a good password');
  await press('Save new password');
  expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login?returnTo=%2Ftrips');
  expect(sentTo(sent, 'POST /api/auth/reset-password')[0].body).toEqual({ token: 'secret', password: 'a good password' });
});

it('an old confirmation link says what to do', async () => {
  window.history.replaceState(null, '', '/confirm-email#token=secret');
  fakeServer({ 'POST /api/auth/verify-email': () => refused('LINK_INVALID', 400) });
  show(<ConfirmEmailForm />);
  await screen.findByRole('heading', { name: 'Confirm email.' });
  await press('Confirm email address');
  expect(await screen.findByRole('alert')).toHaveTextContent('no longer works');
  expect(screen.getByRole('link', { name: 'Log in to ask for a new link' })).toBeInTheDocument();
});

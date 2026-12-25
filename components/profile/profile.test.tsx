import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigate from '@/lib/client/navigate';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { Profile } from './Profile';

const goTo = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
  window.history.replaceState(null, '', '/profile');
});

const OWN = { id: 't1', role: 'owner', memberCount: 1 };
const form = (name: string) => within(screen.getByRole('region', { name }));
const open = async (routes = {}, me = ME) => {
  const sent = fakeServer({ 'GET /api/v1/trips': () => [OWN, { ...OWN, id: 't2' }], ...routes }, me);
  show(<Profile />);
  await screen.findByRole('heading', { level: 1, name: me.name });
  return sent;
};

describe('details', () => {
  it('sends only what was changed, shows it everywhere and tells other tabs', async () => {
    const heard = vi.fn();
    const other = new BroadcastChannel('session');
    other.onmessage = heard;
    let me = ME;
    const sent = await open({
      'GET /api/v1/me': () => me,
      'PATCH /api/v1/me': ({ body }: { body: object }) => (me = { ...me, ...body }),
    });
    const details = form('Account settings');
    await userEvent.clear(details.getByLabelText('Name'));
    await userEvent.type(details.getByLabelText('Name'), 'Anaïs');
    await userEvent.click(details.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('heading', { level: 1, name: 'Anaïs' });
    expect(sentTo(sent, 'PATCH /api/v1/me').map(({ body }) => body)).toEqual([{ name: 'Anaïs' }]);
    expect(screen.getByText('Saved.')).toBeInTheDocument();
    await waitFor(() => expect(heard.mock.calls[0]?.[0].data).toBe('changed'));
    other.close();

    await userEvent.selectOptions(details.getByLabelText('Currency'), 'JPY');
    await userEvent.click(details.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sentTo(sent, 'PATCH /api/v1/me')).toHaveLength(2));
    expect(sentTo(sent, 'PATCH /api/v1/me')[1].body).toEqual({ currency: 'JPY' });
  });

  it('defect 19: takes a link for the photo and no file', async () => {
    const issues = [{ path: 'photoUrl', code: 'invalid_union' }];
    await open({ 'PATCH /api/v1/me': () => refused('BAD_INPUT', 400, { issues }) });
    expect(document.querySelector('input[type="file"]')).toBeNull();
    const details = form('Account settings');
    await userEvent.type(details.getByLabelText('Photo link (optional)'), 'http://img.example/a.jpg');
    await userEvent.click(details.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(details.getByLabelText('Photo link (optional)')).toHaveAccessibleDescription(/starts with https/),
    );
  });

  it('offers no demo data', async () => {
    await open();
    expect(document.body).not.toHaveTextContent(/demo/i);
  });

  it('offers the languages, each in its own words, and keeps a choice', async () => {
    const sent = await open({ 'POST /api/v1/language': () => null });
    const choice = within(screen.getByRole('region', { name: 'Language' })).getByRole('combobox', { name: 'Language' });
    expect(within(choice).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['English', 'Español', 'Français', 'हिन्दी']);
    await userEvent.selectOptions(choice, 'fr');
    await waitFor(() => expect(sentTo(sent, 'POST /api/v1/language')[0]?.body).toEqual({ locale: 'fr' }));
  });
});

describe('email address', () => {
  const fill = async (password: string) => {
    const email = form('Email address');
    await userEvent.type(email.getByLabelText('New email address'), 'new@example.test');
    await userEvent.type(email.getByLabelText('Current password'), password);
    await userEvent.click(email.getByRole('button', { name: 'Change email address' }));
    return email;
  };

  it('changes only after the new one is confirmed, and says so', async () => {
    const sent = await open({ 'POST /api/auth/change-email': () => null });
    const email = await fill('a good password');
    expect(await email.findByText(/We sent a link to new@example.test/)).toHaveTextContent('Until then, the old one stays in use');
    expect(sentTo(sent, 'POST /api/auth/change-email')[0].body).toEqual({
      email: 'new@example.test',
      password: 'a good password',
      returnTo: '/profile',
    });
    expect(email.getByLabelText('Current password')).toHaveValue('');
    expect(email.getByText(ME.email)).toBeInTheDocument();
  });

  it('puts a wrong password beside the password', async () => {
    await open({ 'POST /api/auth/change-email': () => refused('WRONG_PASSWORD', 403) });
    const email = await fill('wrong');
    await waitFor(() => expect(email.getByLabelText('Current password')).toHaveAccessibleDescription(/current password is wrong/));
    expect(email.getByLabelText('New email address')).toHaveValue('new@example.test');
  });
});

describe('password', () => {
  const fill = async (repeat: string) => {
    const password = form('Password');
    await userEvent.type(password.getByLabelText('Current password'), 'old password');
    await userEvent.type(password.getByLabelText('New password'), 'new password 1');
    await userEvent.type(password.getByLabelText('Repeat new password'), repeat);
    await userEvent.click(password.getByRole('button', { name: 'Change password' }));
    return password;
  };

  it('is changed with the current one', async () => {
    const sent = await open({ 'POST /api/auth/change-password': () => null });
    const password = await fill('new password 1');
    expect(await password.findByText(/other devices were logged out/)).toBeInTheDocument();
    expect(sentTo(sent, 'POST /api/auth/change-password')[0].body).toEqual({
      currentPassword: 'old password',
      newPassword: 'new password 1',
    });
    for (const label of ['Current password', 'New password', 'Repeat new password']) {
      expect(password.getByLabelText(label)).toHaveValue('');
    }
  });

  it('is not sent when the two are different', async () => {
    const sent = await open();
    const password = await fill('new password 2');
    expect(password.getByLabelText('Repeat new password')).toHaveAccessibleDescription(/not the same/);
    expect(sentTo(sent, 'POST /api/auth/change-password')).toHaveLength(0);
  });
});

describe('deleting the account', () => {
  const start = async (routes = {}) => {
    const sent = await open(routes);
    await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
    return { sent, dialog: within(dialog), element: dialog };
  };

  it('states what is lost, asks for the password, and ends everywhere', async () => {
    const heard = vi.fn();
    const other = new BroadcastChannel('session');
    other.onmessage = heard;
    const { sent, dialog, element } = await start({ 'POST /api/v1/me/delete': () => null });
    await waitFor(() => expect(element).toHaveTextContent('all 2 of your trips'));
    expect(element).toHaveTextContent('cannot be brought back');
    await userEvent.click(dialog.getByRole('button', { name: 'Delete everything' }));
    expect(sentTo(sent, 'POST /api/v1/me/delete')).toHaveLength(0);

    sessionStorage.setItem('draft:u1:x', '1');
    await userEvent.type(dialog.getByLabelText('Your password, to confirm'), 'a good password');
    await userEvent.click(dialog.getByRole('button', { name: 'Delete everything' }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/'));
    expect(sentTo(sent, 'POST /api/v1/me/delete').map(({ body }) => body)).toEqual([{ password: 'a good password' }]);
    expect(sessionStorage).toHaveLength(0);
    expect(document.body).not.toHaveTextContent(ME.name);
    await waitFor(() => expect(heard.mock.calls.map(([{ data }]) => data)).toContain('logged-out'));
    other.close();
  });

  it('says what becomes of trips with other people on them', async () => {
    const trips = [OWN, { ...OWN, id: 't2', memberCount: 3 }, { id: 't3', role: 'viewer', memberCount: 2 }];
    const { element } = await start({ 'GET /api/v1/trips': () => trips });
    await waitFor(() => expect(element).toHaveTextContent('all 2 of your trips'));
    expect(element).toHaveTextContent('trips of yours that others are on: 1. They lose them too');
    expect(element).toHaveTextContent('your place on trips of others: 1');
  });

  it('keeps everything after a wrong password or a change of mind', async () => {
    const { dialog } = await start({ 'POST /api/v1/me/delete': () => refused('WRONG_PASSWORD', 403) });
    const password = dialog.getByLabelText('Your password, to confirm');
    await userEvent.type(password, 'wrong');
    await userEvent.click(dialog.getByRole('button', { name: 'Delete everything' }));
    await waitFor(() => expect(password).toHaveAccessibleDescription(/current password is wrong/));
    expect(goTo).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Keep my account' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

it('saved places can be removed, and come back if that fails', async () => {
  window.history.replaceState(null, '', '/profile?tab=saved');
  let fail = () => {};
  await open({
    'GET /api/v1/me/saved-cities': () => [
      { key: 'rome', name: 'Rome', costLevel: 'budget', dailyCostInr: 1 },
      { key: 'oslo', name: 'Oslo', costLevel: 'budget', dailyCostInr: 1 },
    ],
    'GET /api/v1/itineraries': () => [],
    'DELETE /api/v1/me/saved-cities/rome': () => new Promise((done) => (fail = () => done(refused('NOT_FOUND', 404)))),
  });
  await screen.findByRole('heading', { name: 'Rome' });
  expect(screen.queryByRole('heading', { name: 'Oslo' })).not.toBeInTheDocument();
  expect(screen.getByText('No saved itineraries yet')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save Rome' }));
  expect(await screen.findByText('No saved cities yet')).toBeInTheDocument();
  fail();
  expect(await screen.findByRole('heading', { name: 'Rome' })).toBeInTheDocument();
  expect(screen.getByText(/could not be changed/)).toBeInTheDocument();
});

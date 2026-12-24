import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeServer, ME, refused, sentTo, show as showPage } from '@/lib/client/testing';
import type { AdminCity, AdminItinerary, AdminUser, Me } from '@/lib/domain/types';
import { AdminFrame } from './AdminFrame';
import { AdminTexts } from './AdminTexts';
import { Cities } from './Cities';
import { Itineraries } from './Itineraries';
import { Overview } from './Overview';
import { Users } from './Users';

const show = (page: ReactNode) => showPage(<AdminTexts>{page}</AdminTexts>);
const ADMIN: Me = { ...ME, role: 'admin' };
beforeEach(() => window.history.replaceState(null, '', '/admin'));

const page = <T,>(items: T[], total = items.length, number = 1) => ({ items, page: number, pageSize: 25, total });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

const ROME: AdminCity = {
  key: 'rome', name: 'Rome', aliases: ['Roma'], countryName: 'Italy', countryCode: 'IT', admin: 'Lazio', region: 'Europe',
  lat: 41.9, lng: 12.5, imageUrl: null, description: 'Old', costLevel: 'moderate', dailyCostInr: 6000, popularity: 90,
};
const day = { cityKey: 'rome', title: 'First', description: 'Walk', activities: ['Colosseum', 'Forum'], costInr: 100, foodInr: 25, transportInr: 12, note: '' };
const ALPS: AdminItinerary = {
  key: 'alps', title: 'Alps', description: 'High', country: 'Italy', region: 'Europe', coverUrl: null, travelStyles: ['Nature'],
  bestTime: 'June', budgetCategory: 'moderate', guidePriceInr: 50_000, featured: false, published: true,
  costBreakdown: { accommodation: 1, food: 2, localTransport: 3, intercityTransport: 4, activities: 5, miscellaneous: 6 },
  days: [day, { ...day, title: 'Second' }],
};

describe('the admin pages', () => {
  it.each([
    ['another person', ME],
    ['a visitor', null],
  ])('do not exist for %s', async (_, me) => {
    const sent = fakeServer({}, me);
    show(<AdminFrame><Overview /></AdminFrame>);
    if (me) expect(await screen.findByRole('heading', { level: 1, name: /wandered off route/ })).toBeInTheDocument();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(document.body).not.toHaveTextContent('Admin dashboard');
    expect(sentTo(sent, 'GET /api/v1/admin/overview')).toHaveLength(0);
  });

  it('show counts', async () => {
    const counts = { users: 12, confirmedUsers: 9, admins: 1, trips: 34, sharedTrips: 5, cities: 39, itineraries: 13, savedCities: 7, savedItineraries: 8 };
    fakeServer({ 'GET /api/v1/admin/overview': () => counts }, ADMIN);
    show(<AdminFrame><Overview /></AdminFrame>);
    expect((await screen.findByText('Trips')).parentElement).toHaveTextContent('34');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('users', () => {
  const user = (id: string, name: string, more: Partial<AdminUser> = {}): AdminUser => ({
    id, name, email: `${id}@example.test`, emailConfirmed: true, role: 'user', createdAt: '2026-12-01T10:00:00Z', ...more,
  });

  it('come in pages', async () => {
    const sent = fakeServer(
      { 'GET /api/v1/admin/users': ({ path }) => (path.endsWith('page=2') ? page([user('u26', 'Zoe')], 26, 2) : page([user('u2', 'Bo')], 26)) },
      ADMIN,
    );
    show(<Users />);
    await screen.findByText('Bo');
    expect(button('Previous')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('Next'));
    await screen.findByText('Zoe');
    expect(screen.getByText('Page 2 of 2 · 26 in total')).toBeInTheDocument();
    await userEvent.click(button('Next'));
    expect(sentTo(sent, 'GET /api/v1/admin/users')).toHaveLength(2);
  });

  it('change role after a question, but never oneself and never without a confirmed address', async () => {
    let role: 'user' | 'admin' = 'user';
    const sent = fakeServer(
      {
        'GET /api/v1/admin/users': () => page([user('u1', 'Ana', { role: 'admin' }), user('u2', 'Bo', { role }), user('u3', 'Cy', { emailConfirmed: false })]),
        'PATCH /api/v1/admin/users/u2': () => ((role = 'admin'), user('u2', 'Bo', { role })),
      },
      ADMIN,
    );
    show(<Users />);
    await userEvent.click(await screen.findByRole('button', { name: 'Make admin: Bo' }));
    expect(screen.queryByRole('button', { name: /Ana|Cy/ })).not.toBeInTheDocument();
    expect(screen.getByText('Email not confirmed')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('u2@example.test');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make admin' }));
    expect(await screen.findByRole('button', { name: 'Remove as admin: Bo' })).toBeInTheDocument();
    expect(sentTo(sent, 'PATCH /api/v1/admin/users/u2')[0].body).toEqual({ role: 'admin' });
  });
});

describe('cities', () => {
  const list = { 'GET /api/v1/admin/cities': () => page([ROME]) };

  it('are searched from the first page, once typing pauses', async () => {
    const sent = fakeServer({ 'GET /api/v1/admin/cities': ({ path }) => page([ROME], path.includes('q=') ? 1 : 90) }, ADMIN);
    show(<Cities />);
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await userEvent.type(screen.getByLabelText('Find a city'), 'rom');
    await screen.findByText(/· 1 in total/);
    const paths = sentTo(sent, 'GET /api/v1/admin/cities').map(({ path }) => path.split('?')[1]);
    expect(paths).toEqual(['page=1', 'page=2', 'page=1&q=rom']);
  });

  it('are edited by sending only what changed', async () => {
    const sent = fakeServer({ ...list, 'PATCH /api/v1/admin/cities/rome': () => ROME }, ADMIN);
    show(<Cities />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Rome' }));
    expect(screen.queryByLabelText('Key')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Other names')).toHaveValue('Roma');
    await userEvent.type(screen.getByLabelText('Other names'), '{enter}{enter} Rom ');
    fireEvent.change(screen.getByLabelText('Latitude'), { target: { value: '-0.5' } });
    await userEvent.click(button('Save changes'));
    await screen.findByText('Saved.');
    expect(sentTo(sent, 'PATCH /api/v1/admin/cities/rome')[0].body).toEqual({ aliases: ['Roma', 'Rom'], lat: -0.5 });
    expect(screen.queryByLabelText('Latitude')).not.toBeInTheDocument();
    expect(button('Edit Rome')).toHaveFocus();
  });

  it('show refusals beside the fields, and keep what was typed', async () => {
    const issues = [{ path: 'key', code: 'taken' }, { path: 'aliases.1', code: 'too_big' }];
    fakeServer({ ...list, 'POST /api/v1/admin/cities': () => refused('BAD_INPUT', 400, { issues }) }, ADMIN);
    show(<Cities />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add a city' }));
    for (const [label, text] of [
      ['Key', 'rome'], ['Name', 'Rome'], ['Country', 'Italy'], ['Country code', 'IT'], ['Region', 'Europe'],
      ['Latitude', '1'], ['Longitude', '2'], ['Cost per person and day (INR)', '3'], ['Popularity (0–100)', '4'],
    ]) {
      await userEvent.type(screen.getByLabelText(label), text);
    }
    await userEvent.click(button('Save changes'));
    await waitFor(() => expect(screen.getByLabelText('Key')).toHaveAccessibleDescription('This is already in use.'));
    expect(screen.getByLabelText('Key')).toHaveFocus();
    expect(screen.getByLabelText('Other names')).toHaveAccessibleDescription(/^Number 2: /);
    expect(screen.getByLabelText('Name')).toHaveValue('Rome');
  });

  it('say where one is used that cannot be deleted', async () => {
    fakeServer({ ...list, 'DELETE /api/v1/admin/cities/rome': () => refused('IN_USE', 409, { trips: 1, itineraries: 3 }) }, ADMIN);
    show(<Cities />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Rome' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this city?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('still in 1 trip and 3 ready-made trips');
  });
});

describe('ready-made trips', () => {
  const list = {
    'GET /api/v1/admin/itineraries': () => page([ALPS]),
    'GET /api/v1/cities': () => [ROME, { ...ROME, key: 'oslo', name: 'Oslo' }],
  };
  const PATCH = 'PATCH /api/v1/admin/itineraries/alps';
  const edit = async (answer: () => unknown = () => ALPS) => {
    const sent = fakeServer({ ...list, [PATCH]: answer }, ADMIN);
    show(<Itineraries />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Alps' }));
    await screen.findByRole('group', { name: 'Day 2' });
    return sent;
  };
  const dayGroup = (number: number) => within(screen.getByRole('group', { name: `Day ${number}` }));

  it('are published and featured with one press', async () => {
    const sent = fakeServer({ ...list, [PATCH]: () => ALPS }, ADMIN);
    show(<Itineraries />);
    const row = within(await screen.findByRole('listitem', { name: 'Alps' }));
    await userEvent.click(row.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(sentTo(sent, PATCH).map(({ body }) => body)).toEqual([{ published: false }]));
  });

  it('put a refusal of one day beside that day', async () => {
    await edit(() =>
      refused('BAD_INPUT', 400, {
        issues: [{ path: 'days.1.activities.1', code: 'other_city' }, { path: 'days.0.title', code: 'too_small' }, { path: 'days.1.cityKey', code: 'unknown' }],
      }),
    );
    await userEvent.type(dayGroup(1).getByLabelText('Note'), 'x');
    await userEvent.click(button('Save changes'));
    await waitFor(() =>
      expect(dayGroup(2).getByLabelText('Activities')).toHaveAccessibleDescription('Number 2: This activity is in another city.'),
    );
    expect(dayGroup(1).getByLabelText('Title of the day')).toHaveAccessibleDescription('Fill this in.');
    expect(dayGroup(2).getByLabelText('City')).toHaveAccessibleDescription(/does not exist/);
    expect(dayGroup(1).getByLabelText('Note')).toHaveValue('x');
  });

  it('keep what was typed when days move, are added or removed', async () => {
    const sent = await edit();
    await userEvent.type(dayGroup(1).getByLabelText('Title of the day'), ' morning');
    await userEvent.click(button('Move day 1 down'));
    expect(dayGroup(2).getByLabelText('Title of the day')).toHaveValue('First morning');
    await userEvent.click(button('Add a day'));
    const third = dayGroup(3);
    // Usually one stays in the same city.
    expect(third.getByLabelText('City')).toHaveValue('rome');
    await userEvent.selectOptions(third.getByLabelText('City'), 'Oslo, Lazio, Italy');
    await userEvent.type(third.getByLabelText('Title of the day'), 'Third');
    await userEvent.type(third.getByLabelText('Activities'), 'Fjord{enter}');
    await userEvent.click(button('Remove day 1'));
    await userEvent.click(button('Save changes'));
    await screen.findByText('Saved.');
    expect(sentTo(sent, PATCH)[0].body).toEqual({
      days: [
        { ...day, title: 'First morning' },
        { cityKey: 'oslo', title: 'Third', description: '', activities: ['Fjord'], costInr: 0, foodInr: 0, transportInr: 0, note: '' },
      ],
    });
  });

  it('find more cities without losing those chosen', async () => {
    const oslo = { ...ROME, key: 'oslo', name: 'Oslo' };
    fakeServer({ ...list, 'GET /api/v1/cities': ({ path }) => (path.includes('q=ro') ? [ROME] : [oslo]) }, ADMIN);
    show(<Itineraries />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Alps' }));
    await screen.findByRole('group', { name: 'Day 2' });
    const [first, second] = [1, 2].map((number) => dayGroup(number).getByLabelText('City'));
    expect(first).toHaveDisplayValue('rome');
    await userEvent.selectOptions(second, 'oslo');
    await userEvent.type(screen.getByLabelText('Find more cities'), 'ro');
    await waitFor(() => expect(first).toHaveDisplayValue('Rome, Lazio, Italy'));
    expect(second).toHaveDisplayValue('Oslo, Lazio, Italy');
  });

  it('keep at least one day', async () => {
    await edit();
    await userEvent.click(button('Remove day 2'));
    expect(screen.queryByRole('button', { name: 'Remove day 1' })).not.toBeInTheDocument();
  });

  it('are deleted after a question', async () => {
    const sent = fakeServer({ ...list, 'DELETE /api/v1/admin/itineraries/alps': () => null }, ADMIN);
    show(<Itineraries />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Alps' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Trips that people made from it stay');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await screen.findByText('The ready-made trip was deleted.');
    expect(sentTo(sent, 'DELETE /api/v1/admin/itineraries/alps')).toHaveLength(1);
  });
});

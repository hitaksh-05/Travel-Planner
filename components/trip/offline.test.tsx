import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from '@/components/trips/Dashboard';
import * as navigate from '@/lib/client/navigate';
import { claim, readSaved, saveTrip } from '@/lib/client/offline';
import { fakeServer, ME, refused, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import { TripPage } from './TripPage';

const copy = (id: string) => ({ id, title: `Trip ${id}`, summary: [], sections: [] });
const ids = () => readSaved().trips.map(({ id }) => id);

beforeEach(() => {
  vi.spyOn(navigate, 'goTo').mockImplementation(() => {});
  claim(ME.id);
  saveTrip(ME.id, copy('t1'));
  saveTrip(ME.id, copy('t2'));
});

describe('copies of trips on the device', () => {
  it('go when a trip is no longer open to the person', async () => {
    fakeServer({ 'GET /api/v1/trips/t1': () => refused('NOT_FOUND', 404) }, ME);
    show(<TripPage id="t1" />);
    await waitFor(() => expect(ids()).toEqual(['t2']));
  });

  it('go when the list of trips no longer has them', async () => {
    fakeServer({ 'GET /api/v1/trips': () => [], 'GET /api/v1/cities': () => [] }, ME);
    show(<Dashboard />);
    await waitFor(() => expect(ids()).toEqual([]));
  });

  it('go when the server says that nobody is logged in', async () => {
    fakeServer({}, null);
    show(<Dashboard />);
    await waitFor(() => expect(readSaved()).toEqual({ user: null, trips: [] }));
  });

  it('go when another account is logged in', async () => {
    fakeServer({ 'GET /api/v1/trips': () => [], 'GET /api/v1/cities': () => [] }, { ...ME, id: 'u2' });
    show(<Dashboard />);
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(readSaved()).toEqual({ user: null, trips: [] }));
  });

  it('go on logging out, from the menu', async () => {
    let loggedIn = true;
    fakeServer({
      'GET /api/v1/me': () => (loggedIn ? ME : refused('LOGIN_REQUIRED', 401)),
      'POST /api/auth/sign-out': () => ((loggedIn = false), {}),
    });
    const { Header } = await import('@/components/shell/Header');
    show(<Header landing={false} />);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Log out' }))[0]);
    await waitFor(() => expect(readSaved()).toEqual({ user: null, trips: [] }));
  });
});

describe('an open trip', () => {
  const trip = testTrip(
    [['rome', 'Rome', 3, [
      testActivity('walk', 'Walk', { startTime: '09:30', costMinor: 1250, note: 'Good shoes' }),
      testActivity('tour', 'Tour', { costMinor: null }),
      testActivity('later', 'Later', { dayOffset: null, costMinor: 500 }),
    ]]],
    { shareKey: 'secret-share-key', isPublic: true },
  );
  const open = async () => {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {} });
    window.history.replaceState(null, '', '/trips/t1');
    fakeServer({ 'GET /api/v1/trips/t1': () => trip }, ME);
    show(<TripPage id="t1" />);
    await screen.findByRole('heading', { level: 1, name: 'Spring' });
  };

  it('is kept on the device with only what is read offline', async () => {
    await open();
    await waitFor(() => expect(ids()[0]).toBe('t1'));
    const kept = JSON.stringify(readSaved().trips[0]);
    for (const text of ['Spring', 'Rome', '09:30 Walk', '€12.50 per person', 'Good shoes', 'Later']) expect(kept).toContain(text);
    expect(kept).not.toContain('secret-share-key');
    expect(kept).not.toContain('€0');
  });

  it('cannot be changed without a connection, and says when it was saved', async () => {
    await open();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByText(/You are offline/)).toHaveTextContent(/Saved on this device/);
    for (const control of screen.getByRole('group').querySelectorAll('button, input, select, textarea')) expect(control).toBeDisabled();
    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    expect(screen.queryByText(/You are offline/)).toBeNull();
    expect(screen.getByRole('group')).toBeEnabled();
  });
});

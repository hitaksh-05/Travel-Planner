import { useQueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/client/api';
import * as navigate from '@/lib/client/navigate';
import { useTrips } from '@/lib/client/queries';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { useLogOut } from './Session';

const goTo = vi.fn();
const reload = vi.fn();
beforeEach(() => {
  goTo.mockReset();
  reload.mockReset();
  vi.spyOn(navigate, 'goTo').mockImplementation(goTo);
  vi.spyOn(navigate, 'reload').mockImplementation(reload);
});

const at = (path: string) => window.history.replaceState(null, '', path);
const trips = { 'GET /api/v1/trips': () => [{ id: 't1', title: 'Secret trip' }] };

function Page() {
  const { data } = useTrips();
  const { logOut, busy } = useLogOut();
  return (
    <>
      <button onClick={logOut}>{busy ? 'busy' : 'leave'}</button>
      <p>{data?.[0]?.title}</p>
    </>
  );
}

/** Another tab of the same browser. */
const otherTab = () => new BroadcastChannel('session');

describe('protected pages', () => {
  it('lead a visitor to login, and back to the same page and query', async () => {
    at('/trips/t1?tab=budget');
    fakeServer();
    show(<p>page</p>);
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Ftrips%2Ft1%3Ftab%3Dbudget'));
    expect(screen.queryByText('page')).not.toBeInTheDocument();
  });

  it('do the same when the session ends while the page is open', async () => {
    at('/trips');
    let ended = false;
    fakeServer({ ...trips, 'POST /api/v1/trips': () => ((ended = true), refused('LOGIN_REQUIRED', 401)) }, ME);
    const { useMutation } = await import('@tanstack/react-query');
    function Save() {
      const { mutate } = useMutation({ mutationFn: () => api('POST', '/api/v1/trips', {}) });
      return <button onClick={() => mutate()}>save</button>;
    }
    show(<><Page /><Save /></>);
    await screen.findByText('Secret trip');
    await userEvent.click(screen.getByText('save'));
    expect(ended).toBe(true);
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Ftrips'));
    expect(screen.queryByText('Secret trip')).not.toBeInTheDocument();
  });

  it('stay as they are when only the connection fails', async () => {
    at('/trips');
    fakeServer({ 'GET /api/v1/me': () => refused('INTERNAL', 500) });
    show(<p>page</p>);
    await new Promise((done) => setTimeout(done, 1300));
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByText('page')).toBeInTheDocument();
  });

  it('leave public pages to everyone', async () => {
    at('/explore');
    const sent = fakeServer();
    show(<p>page</p>);
    await waitFor(() => expect(sent).toHaveLength(1));
    await new Promise((done) => setTimeout(done, 20));
    expect(goTo).not.toHaveBeenCalled();
  });
});

describe('defect 16: logging out', () => {
  it('leaves nothing personal in the page or the browser, also of the previous version', async () => {
    at('/dashboard');
    localStorage.setItem('globetrotter_data_v1', '{"user":{"name":"Ana"}}');
    localStorage.setItem('gt_saved_cities_u1', '["rome"]');
    sessionStorage.setItem('unsaved-edit', 'Secret trip');
    const sent = fakeServer({ ...trips, 'POST /api/auth/sign-out': () => null }, ME);
    show(<Page />);
    await screen.findByText('Secret trip');
    const heard = vi.fn();
    const other = otherTab();
    other.onmessage = heard;

    await userEvent.click(screen.getByText('leave'));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/login'));
    expect(sentTo(sent, 'POST /api/auth/sign-out')).toHaveLength(1);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    // The browser may keep this page for Back, so it must be empty by now.
    expect(document.body).not.toHaveTextContent('Secret trip');
    await waitFor(() => expect(heard.mock.calls[0][0].data).toBe('logged-out'));
    other.close();
  });

  it.each(['here', 'in another tab'])('%s goes to the plain login page, not to one that returns the next person here', async (where) => {
    at('/trips/t1');
    let me: typeof ME | null = ME;
    fakeServer({
      ...trips,
      'GET /api/v1/me': () => me ?? refused('LOGIN_REQUIRED', 401),
      'POST /api/auth/sign-out': () => ((me = null), null),
    });
    show(<Page />);
    await screen.findByText('Secret trip');
    if (where === 'here') await userEvent.click(screen.getByText('leave'));
    else {
      me = null;
      const other = otherTab();
      other.postMessage('logged-out');
      setTimeout(() => other.close(), 50);
    }
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(goTo.mock.calls).toEqual([['/login']]);
  });

  it('does not pretend when the server could not do it', async () => {
    at('/dashboard');
    fakeServer({ ...trips, 'POST /api/auth/sign-out': () => refused('INTERNAL', 500) }, ME);
    show(<Page />);
    await screen.findByText('Secret trip');
    await userEvent.click(screen.getByText('leave'));
    await screen.findByText(/went wrong on our side/);
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByText('leave')).toBeInTheDocument();
  });

  it.each([
    ['/trips/t1', '/login'],
    ['/explore?q=rome', '/explore?q=rome'],
  ])('also empties another tab on %s', async (path, next) => {
    at(path);
    localStorage.setItem('gt_saved_cities_u1', '["rome"]');
    fakeServer(trips, ME);
    show(<Page />);
    await screen.findByText('Secret trip');
    const other = otherTab();
    other.postMessage('logged-out');
    await waitFor(() => expect(goTo).toHaveBeenCalledWith(next));
    expect(document.body).not.toHaveTextContent('Secret trip');
    expect(localStorage).toHaveLength(0);
    other.close();
  });

  it.each(['/explore', '/trips'])('hides %s when it is left, and loads it again when Back shows the stored copy', async (path) => {
    at(path);
    fakeServer(trips, ME);
    show(<Page />);
    await screen.findByText('Secret trip');
    const event = (name: string) => fireEvent(window, Object.assign(new Event(name), { persisted: true }));
    event('pagehide');
    expect(screen.getByText('Secret trip')).not.toBeVisible();
    expect(reload).not.toHaveBeenCalled();
    event('pageshow');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Secret trip')).not.toBeVisible();
    document.body.hidden = false;
  });

  it('leaves the page of an emailed link as it is, because its secret would be lost', async () => {
    at('/reset-password');
    fakeServer();
    show(<p>form</p>);
    for (const name of ['pagehide', 'pageshow']) {
      fireEvent(window, Object.assign(new Event(name), { persisted: true }));
      expect(screen.getByText('form')).toBeVisible();
    }
    expect(reload).not.toHaveBeenCalled();
  });
});

it('starts afresh when someone else logged in from another tab', async () => {
  at('/trips');
  let me = ME;
  fakeServer({ ...trips, 'GET /api/v1/me': () => me });
  show(<Page />);
  await screen.findByText('Secret trip');
  const other = otherTab();
  me = { ...ME, emailConfirmed: false };
  other.postMessage('changed');
  await new Promise((done) => setTimeout(done, 50));
  expect(reload).not.toHaveBeenCalled();
  me = { ...ME, id: 'u2' };
  other.postMessage('changed');
  await waitFor(() => expect(reload).toHaveBeenCalled());
  other.close();
});

it.each(['/reset-password', '/confirm-email'])('leaves %s alone then, because its secret would be lost', async (path) => {
  at(path);
  let me = ME;
  const sent = fakeServer({ ...trips, 'GET /api/v1/me': () => me });
  const client: { current?: ReturnType<typeof useQueryClient> } = {};
  function Form() {
    const queries = useQueryClient();
    useEffect(() => {
      client.current = queries;
    }, [queries]);
    return <p>form</p>;
  }
  show(<Form />);
  await waitFor(() => expect(client.current!.getQueryData(['me'])).toEqual(ME));
  client.current!.setQueryData(['trips', ''], [{ title: 'Secret trip' }]);
  const other = otherTab();
  me = { ...ME, id: 'u2' };
  other.postMessage('changed');
  await waitFor(() => expect(sentTo(sent, 'GET /api/v1/me')).toHaveLength(2));
  // What the first person had loaded is gone all the same.
  await waitFor(() => expect(client.current!.getQueryData(['trips', ''])).toBeUndefined());
  expect(reload).not.toHaveBeenCalled();
  expect(screen.getByText('form')).toBeInTheDocument();
  other.close();
});

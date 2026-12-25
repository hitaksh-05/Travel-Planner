import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as navigate from './navigate';
import { claim, readSaved, saveTrip } from './offline';
import { useCities, useGet, useItineraries, useMe, useSend, useToggleSaved, useTrips } from './queries';
import { fakeServer, ME, refused, sentTo, show, TestProviders } from './testing';

const wrapper = ({ children }: { children: ReactNode }) => <TestProviders>{children}</TestProviders>;
const use = <T,>(hook: () => T) => renderHook(hook, { wrapper }).result;

describe('useMe', () => {
  it('is undefined until known, then the person', async () => {
    fakeServer({}, ME);
    const result = use(useMe);
    expect(result.current.me).toBeUndefined();
    await waitFor(() => expect(result.current.me).toEqual(ME));
  });

  it('is null when logged out, which is not an error', async () => {
    fakeServer();
    const result = use(useMe);
    await waitFor(() => expect(result.current.me).toBeNull());
    expect(result.current.error).toBeNull();
  });
});

describe('loading again', () => {
  it('stops once the thing is gone', async () => {
    let gone = false;
    const sent = fakeServer({ 'GET /api/v1/x': () => (gone ? refused('NOT_FOUND', 404) : []) });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const result = use(() => useGet(['x'], '/api/v1/x', () => true));
    try {
      await waitFor(() => expect(result.current.data).toEqual([]));
      gone = true;
      await act(() => vi.advanceTimersByTimeAsync(30_500));
      await waitFor(() => expect(result.current.data).toBeUndefined());
      await act(() => vi.advanceTimersByTimeAsync(300_000));
      expect(sentTo(sent, 'GET /api/v1/x')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

function TripsPage() {
  const { data } = useTrips();
  return <p>{data?.map(({ id }) => id).join()}</p>;
}

describe('copies kept for reading offline', () => {
  const copy = (id: string) => ({ id, title: id, summary: [], sections: [] });
  const ids = () => readSaved().trips.map(({ id }) => id).sort();

  it('go by a list that was just loaded, never by one loaded before the copy was made', async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
    claim(ME.id);
    saveTrip(ME.id, copy('gone'));
    await new Promise((done) => setTimeout(done, 10));
    const sent = fakeServer({ 'GET /api/v1/trips': () => [{ id: 't1' }] }, ME);
    const page = (shown: boolean) => <TestProviders>{shown && <TripsPage />}</TestProviders>;
    const { rerender } = render(page(true));
    await waitFor(() => expect(ids()).toEqual([]));
    // A trip made and opened afterwards, while the list is still in memory.
    rerender(page(false));
    await new Promise((done) => setTimeout(done, 10));
    saveTrip(ME.id, copy('new'));
    rerender(page(true));
    await screen.findByText('t1');
    expect(sentTo(sent, 'GET /api/v1/trips')).toHaveLength(1);
    expect(ids()).toEqual(['new']);
  });
});

describe('lists', () => {
  it('ask with the filters that are set', async () => {
    const sent = fakeServer({
      'GET /api/v1/trips': () => [],
      'GET /api/v1/cities': () => [],
      'GET /api/v1/itineraries': () => [],
    });
    use(() => useTrips());
    use(() => useCities({ q: ' são & co ', region: 'Europe', costLevel: undefined }));
    use(() => useItineraries({ style: '', maxDays: 7 }));
    await waitFor(() => expect(sent.length).toBeGreaterThanOrEqual(3));
    const paths = sent.map(({ path }) => path);
    expect(paths).toContain('/api/v1/trips');
    expect(paths).toContain('/api/v1/cities?q=s%C3%A3o+%26+co&region=Europe');
    expect(paths).toContain('/api/v1/itineraries?maxDays=7');
  });

  it('show a refusal at once, and load again on retry', async () => {
    let broken = true;
    const sent = fakeServer({ 'GET /api/v1/trips': () => (broken ? refused('FORBIDDEN', 403) : []) });
    const result = use(() => useTrips());
    await waitFor(() => expect(result.current.error).toMatchObject({ code: 'FORBIDDEN' }));
    expect(result.current).toMatchObject({ data: undefined, loading: false });
    expect(sentTo(sent, 'GET /api/v1/trips')).toHaveLength(1);
    broken = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({ data: [], error: null, loading: false }));
  });

  it('never show the answer to an earlier search, and keep the last results until the new ones are there', async () => {
    const answers: Record<string, () => void> = {};
    fakeServer({
      'GET /api/v1/cities': ({ path }) => {
        const q = new URL(path, 'http://x').searchParams.get('q') ?? '';
        return new Promise((done) => (answers[q] = () => done([{ key: q, name: `City ${q}` }])));
      },
    });
    const seen: string[] = [];
    function Search() {
      const [q, setQ] = useState('p');
      const { data, updating } = useCities({ q });
      if (data) seen.push(`${data[0].name}${updating ? ' (updating)' : ` for ${q}`}`);
      return <input aria-label="q" value={q} onChange={(e) => setQ(e.target.value)} />;
    }
    show(<Search />);
    await waitFor(() => expect(answers.p).toBeDefined());
    act(() => answers.p());
    await waitFor(() => expect(seen).toContain('City p for p'));

    await userEvent.type(screen.getByLabelText('q'), 'ar');
    await waitFor(() => expect(answers.par).toBeDefined());
    await userEvent.type(screen.getByLabelText('q'), 'is');
    await waitFor(() => expect(answers.paris).toBeDefined());
    act(() => answers.paris());
    act(() => answers.par());
    await waitFor(() => expect(seen).toContain('City paris for paris'));
    await new Promise((done) => setTimeout(done, 20));
    expect(new Set(seen)).toEqual(new Set(['City p for p', 'City p (updating)', 'City paris for paris']));
  });

  it('do not show an answer that arrives while someone types on', async () => {
    const answers: Record<string, () => void> = {};
    fakeServer({
      'GET /api/v1/cities': ({ path }) => {
        const q = new URL(path, 'http://x').searchParams.get('q') ?? '';
        return new Promise((done) => (answers[q] = () => done([{ key: q }])));
      },
    });
    const { result, rerender } = renderHook(({ q }) => useCities({ q }), { wrapper, initialProps: { q: 'p' } });
    await waitFor(() => expect(answers.p).toBeDefined());
    rerender({ q: 'pa' });
    await act(async () => answers.p());
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(result.current).toMatchObject({ data: undefined, loading: true });
  });

  it('show the failure of a new search instead of the earlier results', async () => {
    fakeServer({
      'GET /api/v1/cities': ({ path }) => (path.includes('region') ? refused('BAD_INPUT', 400) : [{ key: 'rome' }]),
    });
    const { result, rerender } = renderHook(({ region }) => useCities({ region }), {
      wrapper,
      initialProps: { region: '' },
    });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    rerender({ region: 'Mars' });
    expect(result.current).toMatchObject({ data: [{ key: 'rome' }], updating: true });
    await waitFor(() => expect(result.current).toMatchObject({ data: undefined, error: { code: 'BAD_INPUT' } }));
  });
});

describe('useSend', () => {
  it('tells the whole page when the session has ended', async () => {
    fakeServer({ 'POST /api/v1/trips': () => refused('LOGIN_REQUIRED', 401) }, ME);
    const result = use(() => ({ send: useSend(), me: useMe().me }));
    await waitFor(() => expect(result.current.me).toEqual(ME));
    await act(() => expect(result.current.send('POST', '/api/v1/trips', {})).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' }));
    await waitFor(() => expect(result.current.me).toBeNull());
  });
});

describe('useToggleSaved', () => {
  it('knows what is saved from the start, and changes it both ways', async () => {
    let savedCityKeys = ME.savedCityKeys;
    const answer = () => ({ ...ME, savedCityKeys });
    const sent = fakeServer({
      'GET /api/v1/me': answer,
      'PUT /api/v1/me/saved-cities/paris': () => {
        savedCityKeys = ['rome', 'paris'];
        return answer();
      },
      'DELETE /api/v1/me/saved-cities/rome': () => {
        savedCityKeys = ['paris'];
        return answer();
      },
    });
    const result = use(() => useToggleSaved('city'));
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
    expect(result.current.isSaved('paris')).toBe(false);
    act(() => result.current.toggle('paris'));
    await waitFor(() => expect(result.current.isSaved('paris')).toBe(true));
    act(() => result.current.toggle('rome'));
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(false));
    await waitFor(() => expect(sent.filter(({ method }) => method !== 'GET')).toHaveLength(2));
  });

  it('keeps both of two quick changes, whatever the first answer says', async () => {
    let finish = () => {};
    const saved = new Set(ME.savedCityKeys);
    const answer = () => ({ ...ME, savedCityKeys: [...saved] });
    fakeServer({
      'GET /api/v1/me': answer,
      'PUT /api/v1/me/saved-cities/paris': async () => {
        await new Promise<void>((done) => (finish = done));
        saved.add('paris');
        return answer();
      },
      'PUT /api/v1/me/saved-cities/oslo': () => {
        saved.add('oslo');
        return answer();
      },
    });
    const result = use(() => useToggleSaved('city'));
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
    act(() => result.current.toggle('paris'));
    act(() => result.current.toggle('oslo'));
    await waitFor(() => expect(result.current.isSaved('oslo')).toBe(true));
    const seen: boolean[] = [];
    act(() => finish());
    await waitFor(() => {
      seen.push(result.current.isSaved('oslo'), result.current.isSaved('paris'));
      expect(saved).toEqual(new Set(['rome', 'paris', 'oslo']));
    });
    await new Promise((done) => setTimeout(done, 20));
    expect([...seen, result.current.isSaved('oslo'), result.current.isSaved('paris')]).not.toContain(false);
  });

  it.each([2, 3])('ends as the last of %i quick presses asked', async (presses) => {
    let saved = false;
    const answer = () => ({ ...ME, savedCityKeys: saved ? ['rome', 'paris'] : ['rome'] });
    fakeServer({
      'GET /api/v1/me': answer,
      'PUT /api/v1/me/saved-cities/paris': () => ((saved = true), answer()),
      'DELETE /api/v1/me/saved-cities/paris': () => ((saved = false), answer()),
    });
    const result = use(() => useToggleSaved('city'));
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
    // In one go, so that nothing is drawn in between.
    act(() => {
      for (let i = 0; i < presses; i++) result.current.toggle('paris');
    });
    const wanted = presses % 2 === 1;
    await waitFor(() => expect(result.current.isSaved('paris')).toBe(wanted));
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(saved).toBe(wanted);
    expect(result.current.isSaved('paris')).toBe(wanted);
    expect(result.current.keys).toEqual(wanted ? ['rome', 'paris'] : ['rome']);
  });

  it('shows what is really stored after several presses that all fail', async () => {
    let online = true;
    const offline = async () => {
      await new Promise((done) => setTimeout(done, 30));
      throw new TypeError('Failed to fetch');
    };
    fakeServer({
      'GET /api/v1/me': () => (online ? ME : offline()),
      'DELETE /api/v1/me/saved-cities/rome': offline,
      'PUT /api/v1/me/saved-cities/rome': offline,
    });
    const result = use(() => useToggleSaved('city'));
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
    online = false;
    act(() => {
      result.current.toggle('rome');
      result.current.toggle('rome');
      result.current.toggle('rome');
    });
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(false));
    await screen.findByText(/could not be changed/);
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
  });

  it('puts it back and says so when saving fails', async () => {
    fakeServer({ 'PUT /api/v1/me/saved-itineraries/alps': () => refused('NOT_FOUND', 404) }, ME);
    const result = use(() => useToggleSaved('itinerary'));
    await waitFor(() => expect(result.current.isSaved('alps')).toBe(false));
    await screen.findByRole('status');
    act(() => result.current.toggle('alps'));
    await screen.findByText(/could not be changed/);
    expect(result.current.isSaved('alps')).toBe(false);
  });

  it('says so when it is not known who is logged in, and asks again', async () => {
    let broken = true;
    const sent = fakeServer({ 'GET /api/v1/me': () => (broken ? refused('BAD_INPUT', 400) : ME) });
    const result = use(() => ({ ...useToggleSaved('city'), error: useMe().error }));
    act(() => result.current.toggle('paris'));
    await screen.findByText(/still being loaded/);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    broken = false;
    act(() => result.current.toggle('paris'));
    await screen.findByText(/could not be changed/);
    await waitFor(() => expect(result.current.isSaved('rome')).toBe(true));
    expect(sent.filter(({ method }) => method !== 'GET')).toHaveLength(0);
  });

  it('asks a visitor to log in, and returns to the same page', async () => {
    const goTo = vi.spyOn(navigate, 'goTo').mockImplementation(() => {});
    window.history.replaceState(null, '', '/explore?q=rome');
    fakeServer();
    const result = use(() => ({ ...useToggleSaved('city'), me: useMe().me }));
    await waitFor(() => expect(result.current.me).toBeNull());
    act(() => result.current.toggle('rome'));
    expect(goTo).toHaveBeenCalledWith('/login?returnTo=%2Fexplore%3Fq%3Drome');
  });
});

import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Providers } from '@/components/shell/Providers';
import * as navigate from './navigate';
import { useCities, useItineraries, useMe, useToggleSaved, useTrips } from './queries';
import { fakeServer, ME, refused, sentTo, show } from './testing';

const wrapper = ({ children }: { children: ReactNode }) => <Providers>{children}</Providers>;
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

  it('never show the answer to an earlier search', async () => {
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
      const { data } = useCities({ q });
      if (data) seen.push(`${q}: ${data[0].name}`);
      return <input aria-label="q" value={q} onChange={(e) => setQ(e.target.value)} />;
    }
    show(<Search />);
    await waitFor(() => expect(answers.p).toBeDefined());
    act(() => answers.p());
    await waitFor(() => expect(seen).toContain('p: City p'));

    await userEvent.type(screen.getByLabelText('q'), 'ar');
    await waitFor(() => expect(answers.par).toBeDefined());
    await userEvent.type(screen.getByLabelText('q'), 'is');
    await waitFor(() => expect(answers.paris).toBeDefined());
    act(() => answers.paris());
    act(() => answers.par());
    await waitFor(() => expect(seen).toContain('paris: City paris'));
    await new Promise((done) => setTimeout(done, 20));
    expect(new Set(seen)).toEqual(new Set(['p: City p', 'paris: City paris']));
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

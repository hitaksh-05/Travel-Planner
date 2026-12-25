import { act, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextField } from '@/components/ui/Field';
import { FormError } from '@/components/ui/Feedback';
import { ApiError } from './api';
import { dropDraft, keepDraft, readDraft } from './draft';
import { forgetPerson } from './session';
import { createQueryClient } from './queryClient';
import { show } from './testing';
import { useClientToken } from './useClientToken';
import { useFilters } from './useFilters';
import { useForm } from './useForm';
import { useToday } from './useToday';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('useToday', () => {
  const at = (zone: string, now: string) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ now: new Date(now) });
  };

  it.each([
    ['America/Los_Angeles', '2027-03-02T07:30:00Z', '2027-03-01'],
    ['Pacific/Auckland', '2027-02-28T11:01:00Z', '2027-03-01'],
  ])('is the date in %s', (zone, now, today) => {
    at(zone, now);
    expect(renderHook(useToday).result.current).toBe(today);
  });

  it('moves on at midnight while the page stays open', () => {
    at('America/Los_Angeles', '2027-03-02T07:59:00Z');
    const { result } = renderHook(useToday);
    expect(result.current).toBe('2027-03-01');
    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(result.current).toBe('2027-03-02');
  });

  it('is not known on the server, whose date would end up in the stored page', () => {
    const Today = () => String(useToday());
    expect(renderToString(<Today />)).toBe('null');
  });
});

describe('useClientToken', () => {
  it('stays the same for the same contents, until they were accepted', () => {
    const { current } = renderHook(useClientToken).result;
    const first = current.tokenFor({ title: 'Rome' });
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(current.tokenFor({ title: 'Rome' })).toBe(first);
    current.renew();
    expect(current.tokenFor({ title: 'Rome' })).not.toBe(first);
  });

  it('changes with the contents, so that a later version is never answered with the earlier one', () => {
    const { current } = renderHook(useClientToken).result;
    const first = current.tokenFor({ title: 'Rome' });
    expect(current.tokenFor({ title: 'Rome and Paris' })).not.toBe(first);
  });
});

describe('drafts', () => {
  it('are kept for one person until dropped', () => {
    keepDraft('u1', 'new-trip', { title: 'Rome' });
    expect(readDraft('u1', 'new-trip')).toEqual({ title: 'Rome' });
    expect(readDraft('u2', 'new-trip')).toBeNull();
    dropDraft('u1', 'new-trip');
    expect(readDraft('u1', 'new-trip')).toBeNull();
  });

  it('go at logout', () => {
    keepDraft('u1', 'new-trip', { title: 'Rome' });
    forgetPerson(createQueryClient());
    expect(readDraft('u1', 'new-trip')).toBeNull();
  });
});

describe('useFilters', () => {
  it('starts from the address and writes changes back, without empty ones', () => {
    window.history.replaceState(null, '', '/explore?q=rome&other=1');
    const { result } = renderHook(() => useFilters({ q: '', region: '' }));
    expect(result.current[0]).toEqual({ q: 'rome', region: '' });
    act(() => result.current[1]({ region: 'Europe' }));
    expect(result.current[0]).toEqual({ q: 'rome', region: 'Europe' });
    expect(window.location.search).toBe('?q=rome&region=Europe');
    act(() => result.current[1]({ q: '', region: '' }));
    expect(window.location.pathname + window.location.search).toBe('/explore');
  });
});

describe('useForm with nested fields', () => {
  it.each([
    ['days.1.title', 'too_small', 'Second title', 'Fill this in.'],
    ['days.1.activities.2', 'other_city', 'Second activities', 'Number 3: This activity is in another city.'],
    ['travelStyles.0', 'line_break', 'Styles', 'Number 1: Use one line only.'],
  ])('puts %s beside its field', async (path, code, label, text) => {
    function Form() {
      const { onSubmit, fields, error } = useForm(async () => {
        throw new ApiError(400, 'BAD_INPUT', { issues: [{ path, code }] });
      });
      return (
        <form onSubmit={onSubmit}>
          <FormError>{error}</FormError>
          <TextField label="First title" name="days.0.title" error={fields['days.0.title']} />
          <TextField label="Second title" name="days.1.title" error={fields['days.1.title']} />
          <TextField label="Second activities" name="days.1.activities" error={fields['days.1.activities']} />
          <TextField label="Styles" name="travelStyles" error={fields.travelStyles} />
          <button>send</button>
        </form>
      );
    }
    show(<Form />);
    await userEvent.click(screen.getByText('send'));
    expect(await screen.findByLabelText(label)).toHaveAccessibleDescription(text);
    expect(screen.getByLabelText(label)).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

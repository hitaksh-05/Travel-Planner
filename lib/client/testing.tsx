import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { vi } from 'vitest';
import { Providers } from '@/components/shell/Providers';
import { AddTexts } from '@/components/texts/AddTexts';
import common from '@/messages/en.json';
import admin from '@/messages/en.admin.json';
import assistant from '@/messages/en.assistant.json';
import check from '@/messages/en.check.json';
import group from '@/messages/en.group.json';
import type { ErrorCode, Me } from '@/lib/domain/types';
import account from '@/messages/en.account.json';
import budget from '@/messages/en.budget.json';
import catalogue from '@/messages/en.catalogue.json';
import explore from '@/messages/en.explore.json';
import landing from '@/messages/en.landing.json';
import profile from '@/messages/en.profile.json';
import shared from '@/messages/en.shared.json';
import trip from '@/messages/en.trip.json';
import trips from '@/messages/en.trips.json';
import { queryKeys } from './queryClient';

export const ME: Me = {
  id: 'u1',
  name: 'Ana Lima',
  email: 'ana@example.test',
  emailConfirmed: true,
  currency: 'EUR',
  role: 'user',
  photoUrl: null,
  savedCityKeys: ['rome'],
  savedItineraryKeys: [],
};

// Every page's texts at once. Which page loads which, the browser tests see.
const PAGE_TEXTS = [account, admin, assistant, catalogue, check, explore, group, landing, profile, shared, trip, trips, budget];

/** What the layout puts around every page, in English. */
export const TestProviders = ({ children }: { children: ReactNode }) => (
  <Providers locale="en" texts={common}>
    {children}
  </Providers>
);

/** Shows a component inside everything that the real app puts around a page. */
export const show = (page: ReactNode) => render(
    <TestProviders>
      <Reach />
      {PAGE_TEXTS.reduceRight((inside, texts) => <AddTexts texts={texts}>{inside}</AddTexts>, page)}
    </TestProviders>,
  );

let shown: QueryClient;
function Reach() {
  const client = useQueryClient();
  useEffect(() => {
    shown = client;
  }, [client]);
  return null;
}

/** What coming back to the browser tab does after a while. */
export const loadTripsAgain = () => act(() => shown.refetchQueries({ queryKey: queryKeys.trips }));

export const refused = (code: ErrorCode, status: number, details?: unknown) =>
  Response.json({ error: { code, details, ref: 'ref-1' } }, { status });

export interface Sent {
  method: string;
  path: string;
  body: unknown;
}
type Reply = (sent: Sent) => unknown;

/**
 * A pretend server. Routes are `'GET /api/v1/me'`, without the query, and give
 * the JSON to answer with, or a whole `Response`. Anything else is a 404.
 * `me` answers `GET /api/v1/me`; null means logged out. Returns what was sent.
 */
export function fakeServer(routes: Record<string, Reply> = {}, me: Me | null = null): Sent[] {
  const sent: Sent[] = [];
  const all: Record<string, Reply> = {
    'GET /api/v1/me': () => me ?? refused('LOGIN_REQUIRED', 401),
    ...routes,
  };
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const request = { method: init.method ?? 'GET', path, body: init.body ? JSON.parse(String(init.body)) : undefined };
    sent.push(request);
    const reply = all[`${request.method} ${path.split('?')[0]}`];
    const answer = reply ? await reply(request) : refused('NOT_FOUND', 404);
    init.signal?.throwIfAborted();
    return answer instanceof Response ? answer : Response.json(answer ?? null);
  });
  return sent;
}

export const sentTo = (sent: Sent[], route: string) =>
  sent.filter(({ method, path }) => `${method} ${path.split('?')[0]}` === route);

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeServer, ME, refused, sentTo, show } from '@/lib/client/testing';
import { testActivity, testTrip } from '@/lib/client/testTrip';
import type { AssistantChange, AssistantReply } from '@/lib/domain/assistant';
import type { Me, TripView } from '@/lib/domain/types';
import { TripPage } from './TripPage';

const BASE = '/api/v1/trips/t1';
const ASK = `POST ${BASE}/assistant`;
const TRIP = testTrip([['rome', 'Rome', 4, [testActivity('a', 'Forum')]], ['milan', 'Milan', 3]]);
const reply = (more: Partial<AssistantReply> = {}): AssistantReply => ({ kind: 'answer', text: 'Looks fine.', changes: [], unusable: 0, version: 1, unseen: 0, ...more });

async function open(routes: Parameters<typeof fakeServer>[0] = {}, { trip = TRIP, me = ME, assistant = true }: { trip?: TripView; me?: Me; assistant?: boolean } = {}) {
  window.history.replaceState(null, '', '/trips/t1?tab=assistant');
  const sent = fakeServer({ [`GET ${BASE}`]: () => trip, ...routes }, me);
  show(<TripPage id="t1" assistant={assistant} />);
  await screen.findByRole('heading', { level: 1, name: 'Spring' });
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  return sent;
}
async function ask(question: string) {
  await userEvent.type(screen.getByLabelText('Your question'), question);
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
}
const suggesting = (...changes: AssistantChange[]) => ({ [ASK]: () => reply({ changes }) });
const REMOVE: AssistantChange = { do: 'removeStop', stopId: 's-milan' };
const WALK: AssistantChange = { do: 'addActivity', stopId: 's-rome', name: 'Walk', dayOffset: 1 };

describe('the trip assistant', () => {
  it('is not there on a site without one', async () => {
    await open({}, { assistant: false });
    expect(screen.queryByRole('link', { name: 'Assistant' })).toBeNull();
    expect(screen.queryByLabelText('Your question')).toBeNull();
  });

  it('answers as plain text, and sends the last answers along', async () => {
    const texts = ['<b>One</b> https://a.example', 'Two', 'Three', 'Four', 'Five'];
    const sent = await open({ [ASK]: () => reply({ text: texts.shift() }) });
    expect(screen.getByText(/can be wrong/)).toBeInTheDocument();
    expect(screen.getByText(/What is sent to the outside service/)).toBeInTheDocument();
    for (const question of ['q1', 'q2', 'q3', 'q4', 'q5']) {
      await ask(question);
      await waitFor(() => expect(screen.getByRole('button', { name: 'Ask' })).toBeInTheDocument());
    }
    const log = within(screen.getByRole('log'));
    expect(log.getByText('<b>One</b> https://a.example')).toBeInTheDocument();
    expect(log.queryByRole('link')).toBeNull();
    const asked = sentTo(sent, ASK).map(({ body }) => body);
    expect(asked[0]).toEqual({ question: 'q1', earlier: [] });
    expect(asked[4]).toEqual({ question: 'q5', earlier: [{ question: 'q2', answer: 'Two' }, { question: 'q3', answer: 'Three' }, { question: 'q4', answer: 'Four' }] });
  });

  it.each([
    ['offTopic', /only help with this trip/],
    ['official', /check official sources/],
    ['unavailable', /cannot answer at the moment/],
  ] as const)('has its own words for %s', async (kind, words) => {
    await open({ [ASK]: () => reply({ kind, text: '' }) });
    await ask('What?');
    expect(await screen.findByText(words)).toBeInTheDocument();
  });

  it('says when the questions are used up, and gives the question back', async () => {
    await open({ [ASK]: () => refused('RATE_LIMITED', 429, { retryAfterSec: 7_000 }) });
    await ask('Why?');
    expect(await screen.findByText('There are no questions left for now. Try again in 2 hours.')).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toHaveValue('Why?');
  });

  it('needs a confirmed address', async () => {
    await open({}, { me: { ...ME, emailConfirmed: false } });
    expect(screen.getByText('Confirm your email address to use the trip assistant.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your question')).toBeNull();
  });

  it('changes nothing until a suggestion is applied, and then only that', async () => {
    const add: AssistantChange = { do: 'addStop', city: { key: 'springfield', name: 'Springfield', admin: 'Illinois', countryName: 'United States', countryCode: 'US' }, nights: 2 };
    const sent = await open({
      ...suggesting(add, WALK, REMOVE),
      [`POST ${BASE}/stops/s-rome/activities`]: () => ({ ...TRIP, version: 2 }),
    });
    await ask('Ideas?');
    const list = within(await screen.findByRole('list', { name: 'Suggested changes' }));
    expect(list.getByText('Add Springfield (Illinois, United States) at the end, 2 nights')).toBeInTheDocument();
    expect(list.getByText('Remove Milan')).toBeInTheDocument();
    const changes = () => sent.filter(({ method, path }) => method !== 'GET' && !path.endsWith('/assistant'));
    expect(changes()).toEqual([]);
    await userEvent.click(list.getByRole('button', { name: /^Apply: Add “Walk” to Rome on Tue, Mar 2/ }));
    expect(await list.findByText('Applied')).toBeInTheDocument();
    expect(changes()).toEqual([{ method: 'POST', path: `${BASE}/stops/s-rome/activities`, body: { name: 'Walk', dayOffset: 1, version: 1 } }]);
    expect(list.getAllByRole('button')).toHaveLength(2);
  });

  it('applies all in order, and stops when the person says no to a question', async () => {
    const sent = await open({
      ...suggesting(WALK, REMOVE, { do: 'setNights', stopId: 's-rome', nights: 2 }),
      [`POST ${BASE}/stops/s-rome/activities`]: () => ({ ...TRIP, version: 2 }),
      [`DELETE ${BASE}/stops/s-milan`]: () => refused('CONFIRM_REQUIRED', 409, { kind: 'removeStop', activities: 3 }),
    });
    await ask('Ideas?');
    await userEvent.click(await screen.findByRole('button', { name: 'Apply all' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Apply: Remove Milan' })).not.toHaveAttribute('aria-disabled'));
    expect(sentTo(sent, `DELETE ${BASE}/stops/s-milan`).map(({ body }) => body)).toEqual([{ version: 2 }]);
    expect(sentTo(sent, `PATCH ${BASE}/stops/s-rome`)).toEqual([]);
    expect(screen.getAllByText('Applied')).toHaveLength(1);
  });

  it('asks again when someone else changed the trip since the answer', async () => {
    const sent = await open({
      ...suggesting(REMOVE),
      [`DELETE ${BASE}/stops/s-milan`]: () => refused('STALE_VERSION', 409, { trip: { ...TRIP, version: 7 } }),
    });
    await ask('Ideas?');
    await userEvent.click(await screen.findByRole('button', { name: 'Apply: Remove Milan' }));
    expect(await screen.findByText('This trip was changed somewhere else')).toBeInTheDocument();
    expect(sentTo(sent, `DELETE ${BASE}/stops/s-milan`).map(({ body }) => body)).toEqual([{ version: 1 }]);
    expect(screen.queryByText('Applied')).toBeNull();
  });

  it('still says what was applied when the stop has gone', async () => {
    const without = testTrip([['rome', 'Rome', 4]], { version: 2 });
    await open({ ...suggesting(REMOVE), [`DELETE ${BASE}/stops/s-milan`]: () => without });
    await ask('Ideas?');
    const list = within(await screen.findByRole('list', { name: 'Suggested changes' }));
    await userEvent.click(list.getByRole('button', { name: 'Apply: Remove Milan' }));
    expect(await list.findByText('Applied')).toBeInTheDocument();
    expect(list.getByText('Remove Milan')).toBeInTheDocument();
    expect(list.queryByText('Not possible any more')).toBeNull();
  });

  it('offers nothing to viewers', async () => {
    await open(suggesting(REMOVE), { trip: { ...TRIP, role: 'viewer' } });
    await ask('Ideas?');
    expect(await screen.findByText('Looks fine.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Suggested changes' })).toBeNull();
  });

  it('does not offer what is about a stop that has gone', async () => {
    await open(suggesting({ do: 'removeStop', stopId: 'other' }));
    await ask('Ideas?');
    const list = within(await screen.findByRole('list', { name: 'Suggested changes' }));
    expect(list.getByText('Not possible any more')).toBeInTheDocument();
    expect(list.queryByRole('button')).toBeNull();
  });
});

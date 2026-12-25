import { z } from 'zod';
import { MAX_ANSWER, type AssistantChange, type AssistantReply } from '@/lib/domain/assistant';
import { TRAVEL_MODES } from '@/lib/domain/travel';
import { findCities } from '../catalogue/queries';
import { shortText } from '../inputs';
import { MAX_NIGHTS, MAX_TITLE } from '../trips/schemas';
import { isOfficial } from './official';
import type { Plan } from './plan';
import { AssistantError, parseJson } from './provider';

export const MAX_CHANGES = 10;

/** Of an answer. More is never shown, and would only take time. */
const MAX_READ = 5 * MAX_ANSWER;

const PATH = String.raw`(?:[/:?#]\S+)?`;
const LABEL = String.raw`[\p{L}\p{M}\p{N}-]`;
/**
 * Addresses, also bare ones such as `example.com/x`, as many programs make links
 * of them. Any ending counts, because there are more than a thousand. A sentence
 * without a space after its full stop is taken for one too, which does no harm.
 */
const LINK = new RegExp(
  [
    String.raw`\b[a-z][a-z\d+.-]*:\/\/\S*|\bhttps?:\S*|\bwww\.\S*`,
    // The name before the ending has a letter, unlike "7.Mai".
    String.raw`(?<!${LABEL})(?:[\w.+-]+@)?(?:${LABEL}+\.)*(?=[\p{N}-]*\p{L})${LABEL}+\.(?:xn--[a-z\d-]+|[a-z]{2,}(?![a-z\d])|\p{L}[\p{L}\p{M}]+(?!${LABEL}))${PATH}`,
    String.raw`(?<!${LABEL})\d+\.(?:com|net|org|info|cn|xyz|top|vip)\b${PATH}`,
    String.raw`(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.]*\d)${PATH}`,
    // Browsers read these full stops as dots.
    String.raw`(?<![a-z\d-])[a-z\d-]+[．。｡](?:[a-z\d-]+[.．。｡])*[a-z]{2,}(?![a-z\d])${PATH}`,
  ].join('|'),
  'giu',
);
/** Programs and web pages, which no question about a trip needs. French puts a space before a semicolon. */
const CODE = /```|<\/?(?:script|html|body|div|style|svg|iframe)\b|=>|(?<!\s);\s*\n|\b(?:def|function|class)\s+\w+\s*[({:]/i;

/** Without control characters and those that turn the direction of the text around. */
const clean = (text: string): string =>
  text
    .toWellFormed()
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n]|[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .trim();

const day = z.int().min(1).max(MAX_NIGHTS + 1).nullable();
const nights = z.int().min(0).max(MAX_NIGHTS);
const ref = z.string().max(20);
/** One line that people can see, and no link that somebody might open. */
const activityName = z.string().max(1_000).transform(clean).pipe(shortText(MAX_TITLE)).refine((name) => name.search(LINK) < 0);

const suggestion = z.discriminatedUnion('do', [
  z.object({ do: z.literal('addStop'), town: z.string().min(1).max(100), countryCode: z.string().length(2).toUpperCase(), nights }),
  z.object({ do: z.literal('removeStop'), stop: ref }),
  z.object({ do: z.literal('setNights'), stop: ref, nights }),
  z.object({ do: z.literal('addActivity'), stop: ref, name: activityName, day: day.default(null) }),
  z.object({ do: z.literal('moveActivity'), activity: ref, day }),
  z.object({ do: z.literal('setMode'), stop: ref, mode: z.enum(TRAVEL_MODES) }),
]);
type Suggestion = z.infer<typeof suggestion>;

const answer = z.object({
  kind: z.enum(['answer', 'offTopic', 'official']),
  answer: z.string().default(''),
  // Read one by one, so that a bad one does not spoil the others.
  changes: z.array(z.unknown()).default([]),
});

export type ReadReply = Pick<AssistantReply, 'kind' | 'text' | 'changes' | 'unusable'>;

/**
 * Makes something safe of whatever a provider wrote. Throws `AssistantError` if
 * nothing in it is of use. Suggestions are only kept if they fit this trip.
 */
export async function readReply(written: string, { question, plan, mayChange }: { question: string; plan: Plan; mayChange: boolean }): Promise<ReadReply> {
  // Some models put words or a fence around the object.
  const { success, data } = answer.safeParse(parseJson(written.slice(written.indexOf('{'), written.lastIndexOf('}') + 1)));
  if (!success) throw new AssistantError('The provider did not keep to the form of an answer.');
  const text = clean(data.answer.slice(0, MAX_READ));
  if (data.kind === 'offTopic' || CODE.test(text)) return { kind: 'offTopic', text: '', changes: [], unusable: 0 };

  const { changes, unusable } = mayChange ? await readChanges(data.changes, plan) : { changes: [], unusable: 0 };
  if (data.kind === 'official' || isOfficial(question) || isOfficial(text)) return { kind: 'official', text: '', changes, unusable };
  if (text === '' && changes.length === 0) throw new AssistantError('The provider gave an empty answer.');
  return { kind: 'answer', text: shorten(text.replace(LINK, '[…]')), changes, unusable };
}

const shorten = (text: string): string =>
  text.length <= MAX_ANSWER ? text : `${text.slice(0, MAX_ANSWER - 1).toWellFormed()}…`;

async function readChanges(written: unknown[], plan: Plan) {
  const changes = new Map<string, AssistantChange>();
  let unusable = Math.max(0, written.length - MAX_CHANGES);
  for (const each of written.slice(0, MAX_CHANGES)) {
    const { data } = suggestion.safeParse(each);
    const change = data && (await fit(data, plan));
    if (change) changes.set(JSON.stringify(change), change);
    else unusable++;
  }
  return { changes: [...changes.values()], unusable };
}

/** Null for what is not on this trip or would change nothing. The trip's own rules are checked when it is applied. */
async function fit(wanted: Suggestion, { stops, activities }: Plan): Promise<AssistantChange | null> {
  const offset = (number: number | null) => (number === null ? null : number - 1);
  if (wanted.do === 'addStop') {
    const city = await findTown(wanted);
    return city && { do: 'addStop', city, nights: wanted.nights };
  }
  if (wanted.do === 'moveActivity') {
    const found = activities.get(wanted.activity);
    const dayOffset = offset(wanted.day);
    if (!found || (dayOffset ?? 0) > found.stop.nights || dayOffset === found.activity.dayOffset) return null;
    return { do: 'moveActivity', activityId: found.activity.id, dayOffset };
  }
  const stop = stops.get(wanted.stop);
  if (!stop) return null;
  const stopId = stop.id;
  switch (wanted.do) {
    case 'removeStop':
      return { do: 'removeStop', stopId };
    case 'setNights':
      return wanted.nights === stop.nights ? null : { do: 'setNights', stopId, nights: wanted.nights };
    case 'addActivity': {
      const dayOffset = offset(wanted.day);
      return (dayOffset ?? 0) > stop.nights ? null : { do: 'addActivity', stopId, name: wanted.name, dayOffset };
    }
    case 'setMode': {
      const isLast = [...stops.values()].at(-1) === stop;
      return isLast ? null : { do: 'setMode', stopId, mode: wanted.mode };
    }
  }
}

/** Of our own list. The best match in that country. */
async function findTown({ town, countryCode }: { town: string; countryCode: string }) {
  const q = clean(town);
  // Without a word to search for, it would be the most popular city.
  if ([...q.replace(/[\s.,]/g, '')].length < 2) return null;
  const city = (await findCities({ q })).find((each) => each.countryCode === countryCode);
  return city ? { key: city.key, name: city.name, admin: city.admin, countryName: city.countryName, countryCode: city.countryCode } : null;
}

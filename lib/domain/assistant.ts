import type { TravelMode } from './travel';
import type { CitySummary } from './types';

/** In characters. */
export const MAX_QUESTION = 500;
export const MAX_ANSWER = 1_200;
/** How many earlier questions, with their answers, go along with a new one. */
export const MAX_EARLIER = 3;
/** Per person. */
export const MESSAGES_A_DAY = 20;
/** The same while an account is less than a day old, so that making many accounts helps little. */
export const MESSAGES_ON_FIRST_DAY = 5;

/** Something the trip assistant suggests. It is only ever done by the person, as any other change to the trip. */
export type AssistantChange =
  /** At the end of the route. */
  | { do: 'addStop'; city: Pick<CitySummary, 'key' | 'name' | 'admin' | 'countryName' | 'countryCode'>; nights: number }
  | { do: 'removeStop'; stopId: string }
  | { do: 'setNights'; stopId: string; nights: number }
  | { do: 'addActivity'; stopId: string; name: string; dayOffset: number | null }
  | { do: 'moveActivity'; activityId: string; dayOffset: number | null }
  /** From this stop to the next one. */
  | { do: 'setMode'; stopId: string; mode: TravelMode };

/**
 * `offTopic`: not about the trip or the app. `official`: about visas, health or
 * safety, which only official sources can answer. `unavailable`: no provider gave
 * a usable answer. Only an `answer` has a text; the app has its own for the others.
 */
export type AssistantReplyKind = 'answer' | 'offTopic' | 'official' | 'unavailable';

export interface AssistantReply {
  kind: AssistantReplyKind;
  /** Plain text by a language model, which may be wrong. */
  text: string;
  changes: AssistantChange[];
  /** How many suggestions made no sense for this trip and were left out. */
  unusable: number;
  /** Of the trip that it looked at. */
  version: number;
  /** Activities that it did not see, because the trip has too many. */
  unseen: number;
}

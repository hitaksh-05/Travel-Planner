import type { Locale } from '@/lib/domain/locale';
import type account from '@/messages/en.account.json';
import type admin from '@/messages/en.admin.json';
import type assistant from '@/messages/en.assistant.json';
import type budget from '@/messages/en.budget.json';
import type catalogue from '@/messages/en.catalogue.json';
import type check from '@/messages/en.check.json';
import type explore from '@/messages/en.explore.json';
import type group from '@/messages/en.group.json';
import type landing from '@/messages/en.landing.json';
import type offline from '@/messages/en.offline.json';
import type profile from '@/messages/en.profile.json';
import type server from '@/messages/en.server.json';
import type shared from '@/messages/en.shared.json';
import type trip from '@/messages/en.trip.json';
import type trips from '@/messages/en.trips.json';
import type common from '@/messages/en.json';

/** The files of texts, one of each per language. `common` is what every page has, `<language>.json`. */
export interface TextFiles {
  common: typeof common;
  account: typeof account;
  admin: typeof admin;
  assistant: typeof assistant;
  budget: typeof budget;
  catalogue: typeof catalogue;
  check: typeof check;
  explore: typeof explore;
  group: typeof group;
  landing: typeof landing;
  offline: typeof offline;
  profile: typeof profile;
  server: typeof server;
  shared: typeof shared;
  trip: typeof trip;
  trips: typeof trips;
}

export async function loadTexts<File extends keyof TextFiles>(locale: Locale, file: File): Promise<TextFiles[File]> {
  const name = file === 'common' ? locale : `${locale}.${file as Exclude<keyof TextFiles, 'common'>}` as const;
  return (await import(`@/messages/${name}.json`)).default;
}

/** The texts that only the server has: emails and the frame of the legal pages. */
export const serverTexts = (locale: Locale) => loadTexts(locale, 'server');

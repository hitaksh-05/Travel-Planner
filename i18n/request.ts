import { getRequestConfig } from 'next-intl/server';
import account from '@/messages/en.account.json';
import budget from '@/messages/en.budget.json';
import catalogue from '@/messages/en.catalogue.json';
import explore from '@/messages/en.explore.json';
import landing from '@/messages/en.landing.json';
import profile from '@/messages/en.profile.json';
import shared from '@/messages/en.shared.json';
import trip from '@/messages/en.trip.json';
import trips from '@/messages/en.trips.json';
import en from '@/messages/en.json';

// Server components have all of them; browsers only get what a page adds, see `components/texts`.
const messages = {
  ...en,
  ...catalogue,
  ...explore,
  ...landing,
  ...profile,
  ...shared,
  ...trip,
  ...trips,
  account: { ...en.account, ...account.account },
  trip: { ...trip.trip, ...budget.trip },
};

/** One language for now, so no address names it. */
export default getRequestConfig(async () => ({ locale: 'en', messages, timeZone: 'UTC' }));

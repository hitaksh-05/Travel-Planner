import type en from './messages/en.json';
import type account from './messages/en.account.json';
import type budget from './messages/en.budget.json';
import type catalogue from './messages/en.catalogue.json';
import type explore from './messages/en.explore.json';
import type landing from './messages/en.landing.json';
import type profile from './messages/en.profile.json';
import type shared from './messages/en.shared.json';
import type trip from './messages/en.trip.json';
import type trips from './messages/en.trips.json';
import type assistant from './messages/en.assistant.json';
import type check from './messages/en.check.json';
import type group from './messages/en.group.json';
import type admin from './messages/en.admin.json';

// Makes a missing or misspelt message a type error.
declare module 'next-intl' {
  interface AppConfig {
    Locale: import('./lib/domain/locale').Locale;
    // Texts in `en.server.json` and `en.legal.json` are left out, because browsers do not get them.
    Messages: typeof en &
      typeof admin &
      typeof assistant &
      typeof check &
      typeof group &
      typeof account &
      typeof budget &
      typeof catalogue &
      typeof explore &
      typeof landing &
      typeof profile &
      typeof shared &
      typeof trip &
      typeof trips;
  }
}

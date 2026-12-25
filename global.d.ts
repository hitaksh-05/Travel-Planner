import type en from './messages/en.json';
import type assistant from './messages/en.assistant.json';
import type check from './messages/en.check.json';
import type group from './messages/en.group.json';
import type admin from './messages/en.admin.json';

// Makes a missing or misspelt message a type error.
declare module 'next-intl' {
  interface AppConfig {
    Locale: 'en';
    // Texts in `en.server.json` are left out, because browsers do not get them.
    Messages: typeof en & typeof admin & typeof assistant & typeof check & typeof group;
  }
}

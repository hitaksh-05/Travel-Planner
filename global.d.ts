import type en from './messages/en.json';

// Makes a missing or misspelt message a type error.
declare module 'next-intl' {
  interface AppConfig {
    Locale: 'en';
    Messages: typeof en;
  }
}

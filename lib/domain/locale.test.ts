import { describe, expect, it } from 'vitest';
import { localeOf, requestLocale } from './locale';

describe('the language of a visitor', () => {
  it('is the one they chose', () => {
    expect(localeOf('fr', 'es-ES,es;q=0.9')).toBe('fr');
  });

  it('else the best of their browser that the site has', () => {
    expect(localeOf(undefined, 'de-DE,de;q=0.9,hi-IN;q=0.8,en;q=0.7')).toBe('hi');
    expect(localeOf(undefined, 'en;q=0.4, ES-mx;q=0.9')).toBe('es');
    expect(localeOf(undefined, 'fr;q=0, es;q=0.1')).toBe('es');
  });

  it('else English, also for nonsense', () => {
    for (const header of [null, '', '*', 'de', 'fr;q=x', ';;,,', 'toString']) expect(localeOf('xx', header)).toBe('en');
    expect(localeOf('constructor', null)).toBe('en');
  });

  it('is read from a request', () => {
    expect(requestLocale(new Headers({ cookie: 'a=1; locale=es', 'accept-language': 'fr' }))).toBe('es');
    expect(requestLocale(new Headers({ cookie: 'mylocale=es', 'accept-language': 'fr' }))).toBe('fr');
    expect(requestLocale(new Headers())).toBe('en');
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/lib/domain/locale';
import common from '@/messages/en.json';
import { crashTexts } from './texts';

const folder = new URL('../../messages/', import.meta.url);
/** The legal texts are only in English, so that nobody takes a translation for reviewed. */
const ENGLISH_ONLY = ['en.legal.json'];

const fileOf = (locale: string, part: string) => `${locale}${part && `.${part}`}.json`;
const parts = readdirSync(folder)
  .filter((name) => /^en\b/.test(name) && !ENGLISH_ONLY.includes(name))
  .map((name) => name.slice(3, -'json'.length).replace(/\.$/, ''));

function flat(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string') return [[at, value]];
  return Object.entries(value as object).flatMap(([key, inner]) => flat(inner, at ? `${at}.${key}` : key));
}
const read = (name: string) => flat(JSON.parse(readFileSync(new URL(name, folder), 'utf8')));

/** What a message needs filled in: the names and kinds of its values, its tags, and the choices of a `select`. */
function needs(message: string): string[] {
  const found = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
      if (element.type === TYPE.tag) {
        found.add(`<${element.value}>`);
        walk(element.children);
        continue;
      }
      const isPlural = element.type === TYPE.plural;
      found.add(`${element.value}:${isPlural ? `plural:${element.pluralType}` : element.type}`);
      if (element.type !== TYPE.select && !isPlural) continue;
      // Which plural forms there are differs between languages, but not those for exact numbers.
      const choices = Object.keys(element.options);
      expect(choices, message).toContain('other');
      for (const choice of choices) if (!isPlural || choice.startsWith('=')) found.add(`${element.value}=${choice}`);
      for (const option of Object.values(element.options)) walk(option.value);
    }
  };
  walk(parse(message));
  return [...found].sort();
}

describe.each(LOCALES.filter((locale) => locale !== 'en'))('the texts in %s', (locale) => {
  it('has the same files as English', () => {
    expect(readdirSync(folder).filter((name) => name.startsWith(`${locale}.`)).sort()).toEqual(
      parts.map((part) => fileOf(locale, part)).sort(),
    );
  });

  it.each(parts)('has the keys and placeholders of English: %s', (part) => {
    const english = read(fileOf('en', part));
    const texts = read(fileOf(locale, part));
    expect(texts.map(([key]) => key)).toEqual(english.map(([key]) => key));
    const wrong = english.flatMap(([key, message], i) => {
      const [, text] = texts[i];
      const differs = text.trim() === '' || JSON.stringify(needs(text)) !== JSON.stringify(needs(message));
      return differs ? [`${key}: ${text}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  it('is translated, not a copy of the English', () => {
    const english = parts.flatMap((part) => read(fileOf('en', part)));
    const texts = parts.flatMap((part) => read(fileOf(locale, part)));
    const same = english.filter(([, message], i) => texts[i][1] === message);
    expect(same.length).toBeLessThan(english.length / 10);
  });
});

it('keeps the English of the page of last resort up to date', () => {
  expect(crashTexts()).toEqual({ locale: 'en', crash: common.crash });
});

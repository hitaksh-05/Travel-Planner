import { z } from 'zod';
import { distanceKm } from '@/lib/domain/travel';

/** A picture that anyone may use, as long as author and licence are shown with it. */
export interface Photo {
  url: string;
  /** The author. */
  credit: string;
  /** Such as `CC BY-SA 4.0`. */
  licence: string;
}

export interface PhotoSubject {
  name: string;
  lat: number;
  lng: number;
  /** Such as `Q243`. */
  wikidataId?: string;
}

/** A picture of something with the same name elsewhere is worse than none. */
const MAX_KM = 20;
/** One of the sizes that Wikimedia keeps ready. */
const WIDTH = 960;
/** Wikimedia allows 50, but its entries for well-known places are large. */
const PER_REQUEST = 25;
/** Wikimedia refuses programs that do not say what they are. */
const HEADERS = { 'User-Agent': 'travel-planner/1.0' };

/** Null if there is no free picture. Throws if Wikimedia gives no answer. Sends the name and the position, nothing else. */
export async function findPhoto(subject: PhotoSubject, signal: AbortSignal): Promise<Photo | null> {
  if (subject.wikidataId) return (await findPhotos([subject], signal))[0];
  const file = await fileOfArticle(subject, signal);
  return file ? ((await loadPhotos([file], signal)).get(plainFile(file)) ?? null) : null;
}

/** The same for many at once that have a `wikidataId`, in their order, with few requests. */
export async function findPhotos(subjects: PhotoSubject[], signal: AbortSignal): Promise<(Photo | null)[]> {
  const files: (string | null)[] = [];
  const photos = new Map<string, Photo>();
  // One after another, as Wikimedia asks.
  for (let i = 0; i < subjects.length; i += PER_REQUEST) {
    const part = await filesOfEntries(subjects.slice(i, i + PER_REQUEST), signal);
    files.push(...part);
    const names = part.filter((file) => file !== null);
    if (names.length > 0) for (const [file, photo] of await loadPhotos(names, signal)) photos.set(file, photo);
  }
  return files.map((file) => (file && photos.get(plainFile(file))) || null);
}

async function ask(host: string, params: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({ ...params, format: 'json', formatversion: '2' }).toString();
  const response = await fetch(url, { cache: 'no-store', headers: HEADERS, signal });
  if (!response.ok) throw new Error(`Wikimedia answered ${response.status}.`);
  const answer: unknown = await response.json();
  if (typeof answer !== 'object' || answer === null || 'error' in answer) throw new Error('Wikimedia refused a question.');
  return answer;
}

const isNear = (subject: PhotoSubject, at: { lat: number; lng: number }) => distanceKm(subject, at) <= MAX_KM;

/** One statement of a Wikidata entry. */
const claim = <T extends z.ZodType>(value: T) =>
  z.array(z.object({ rank: z.string().optional(), mainsnak: z.object({ datavalue: z.object({ value }) }) }).nullable().catch(null)).catch([]);
const entry = z.object({
  claims: z.object({
    /** Picture. */
    P18: claim(z.string()).optional(),
    /** Position. */
    P625: claim(z.object({ latitude: z.number(), longitude: z.number() })).optional(),
  }),
});

/** The picture that Wikidata has for each, if it is about something near there. */
async function filesOfEntries(subjects: PhotoSubject[], signal: AbortSignal): Promise<(string | null)[]> {
  const ids = [...new Set(subjects.map(({ wikidataId }) => wikidataId))].join('|');
  const answer = await ask('www.wikidata.org', { action: 'wbgetentities', ids, props: 'claims' }, signal);
  const { entities } = z.object({ entities: z.record(z.string(), z.unknown()) }).parse(answer);
  return subjects.map((subject) => {
    const { data } = entry.safeParse(entities[subject.wikidataId!]);
    const file = best(data?.claims.P18);
    const at = best(data?.claims.P625);
    // Without a position it can be a chain or a kind of thing.
    return file && at && isNear(subject, { lat: at.latitude, lng: at.longitude }) ? file : null;
  });
}

function best<T>(claims: ({ rank?: string; mainsnak: { datavalue: { value: T } } } | null)[] = []): T | undefined {
  const usable = claims.filter((each) => each !== null && each.rank !== 'deprecated');
  return (usable.find((each) => each?.rank === 'preferred') ?? usable[0])?.mainsnak.datavalue.value;
}

const article = z.object({
  title: z.string(),
  index: z.number().catch(Infinity),
  pageimage: z.string(),
  coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).min(1),
});

/** The free picture of the English Wikipedia's article with this name near there. */
async function fileOfArticle(subject: PhotoSubject, signal: AbortSignal): Promise<string | null> {
  const { name, lat, lng } = subject;
  const answer = await ask(
    'en.wikipedia.org',
    {
      action: 'query',
      generator: 'search',
      gsrsearch: `intitle:"${name.replaceAll(/["\\]/g, ' ')}" nearcoord:${MAX_KM}km,${lat},${lng}`,
      gsrnamespace: '0',
      gsrlimit: '10',
      prop: 'coordinates|pageimages',
      colimit: '10',
      piprop: 'name',
      pilicense: 'free',
      pilimit: '10',
    },
    signal,
  );
  // Without a result there is no `query` at all.
  const { query } = z.object({ query: z.object({ pages: z.array(z.unknown()) }).optional() }).parse(answer);
  const matches = (query?.pages ?? [])
    .flatMap((page) => article.safeParse(page).data ?? [])
    // Such as "Springfield, Illinois" and "Tower (Paris)".
    .filter(({ title }) => plain(title.replace(/(,| \().*$/, '')) === plain(name))
    .filter(({ coordinates: [{ lat, lon }] }) => isNear(subject, { lat, lng: lon }))
    .sort((a, b) => a.index - b.index);
  return matches[0]?.pageimage ?? null;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Wikimedia treats these as the same file. */
const plainFile = (name: string) => {
  const spaced = name.replace(/^File:/, '').replaceAll('_', ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** Those that may be changed and used for any purpose. Not "NC" or "ND", and not GFDL, which wants its whole text shown. */
const FREE = /^(cc0|cc[ -]by([ -]sa)?[ -]\d|public domain|pd([ -]|$)|no restrictions$)/i;
const PICTURES = ['image/jpeg', 'image/png', 'image/webp'];

const value = z.object({ value: z.coerce.string() }).optional().catch(undefined);
const filePage = z.object({
  title: z.string(),
  imageinfo: z
    .array(
      z.object({
        thumburl: z.string().optional(),
        url: z.string(),
        mime: z.string(),
        extmetadata: z.object({ Artist: value, Credit: value, LicenseShortName: value }),
      }),
    )
    .min(1),
});

/** By file name, as `plainFile` writes it. Files that are not free are left out. */
async function loadPhotos(files: string[], signal: AbortSignal): Promise<Map<string, Photo>> {
  const answer = await ask(
    'commons.wikimedia.org',
    {
      action: 'query',
      titles: [...new Set(files.map((file) => `File:${plainFile(file)}`))].join('|'),
      prop: 'imageinfo',
      iiprop: 'url|mime|extmetadata',
      iiurlwidth: String(WIDTH),
      iiextmetadatafilter: 'Artist|Credit|LicenseShortName',
      iiextmetadatalanguage: 'en',
    },
    signal,
  );
  const { query } = z.object({ query: z.object({ pages: z.array(z.unknown()) }) }).parse(answer);
  const photos = new Map<string, Photo>();
  for (const page of query.pages) {
    const { data } = filePage.safeParse(page);
    if (!data) continue;
    const [{ thumburl, url: original, mime, extmetadata }] = data.imageinfo;
    const url = thumburl ?? original;
    const licence = readable(extmetadata.LicenseShortName?.value ?? '', 60);
    const author = readable(extmetadata.Artist?.value ?? '', 200) || readable(extmetadata.Credit?.value ?? '', 200);
    // Works in the public domain need no author, the others must name one.
    const credit = author || (/^cc[ -]by/i.test(licence) ? '' : 'Wikimedia Commons');
    if (!FREE.test(licence) || !credit || !PICTURES.includes(mime)) continue;
    if (!url.startsWith('https://upload.wikimedia.org/')) continue;
    photos.set(plainFile(data.title), { url, credit, licence });
  }
  return photos;
}

/** Far more than any author needs. A huge text would keep the server busy for minutes. */
const MAX_HTML = 5_000;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Wikimedia writes authors as HTML. This is shown as text, never as HTML. */
function readable(html: string, most: number): string {
  const text = html
    .slice(0, MAX_HTML)
    // The end can be missing, also because it was cut off.
    .replace(/<(style|script)\b[\s\S]*?(<\/\1>|$)/gi, '')
    .replace(/<[^>]*(>|$)/g, ' ')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, decimal, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? whole;
      const code = decimal ? Number(decimal) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replaceAll('\0', '')
    .toWellFormed()
    .replace(/\s+/g, ' ')
    .trim();
  const characters = [...text];
  return characters.length <= most ? text : `${characters.slice(0, most - 1).join('')}…`;
}

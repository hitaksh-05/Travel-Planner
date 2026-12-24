import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { COUNTRIES } from '@/lib/data/countries';
import { MAX_ALIASES, parseTown, plainName, TOWNS_FILE } from '@/lib/server/catalogue/towns';

/**
 * Makes the town file from GeoNames (CC BY 4.0). Download and unpack
 * https://download.geonames.org/export/dump/cities5000.zip and
 * admin1CodesASCII.txt from the same place into one folder, then:
 * `npx tsx scripts/buildTowns.ts <folder>`
 */

/** Parts of towns, and places that nobody lives in any more. */
const LEFT_OUT = new Set(['PPLX', 'PPLQ', 'PPLH', 'PPLCH', 'PPLW']);

/** Local, older and English names of much-visited cities. They come first where GeoNames lists more than fit. */
const WELL_KNOWN = new Set(
  `Aachen Antwerpen Athina Bangalore Basel Bengaluru Beograd Bombay Bratislava Brugge Bruges Bruxelles Brussel București
  Calcutta Canton Cartagena Cologne Constantinople Côrdoba Firenze Den Haag Genève Genf Genova Gent Göteborg Gothenburg
  Hanoi Kiev Kyiv Köln København Kraków Krakow La Habana Leningrad Lisboa Livorno Lyon Madras Marseille Mexico Milano
  Moskva München Napoli New Delhi Nice Nürnberg NYC Peking Pequim Poona Praha Pressburg Rangoon Rhodes Rodos Roma Saigon
  Sevilla Sankt-Peterburg St Petersburg Tbilisi Thessaloniki Tiflis Torino Trivandrum Varanasi Banaras Benares Venezia
  Warszawa Wien Yangon Zürich Київ Москва Санкт-Петербург Αθήνα Θεσσαλονίκη القاهرة תל־אביב ירושלים दिल्ली मुंबई
  東京 京都 大阪 北京 上海 서울 부산`.split(/\s+/),
);
for (const name of ['Den Haag', 'La Habana', 'New Delhi', 'St Petersburg', 'St. Petersburg', 'Ciudad de México', 'Mexico City', 'Krung Thep', 'Al Qahirah', 'New York City', 'กรุงเทพมหานคร']) {
  WELL_KNOWN.add(name);
}

const SCRIPTS = ['Latin', 'Han', 'Hiragana', 'Katakana', 'Hangul', 'Cyrillic', 'Arabic', 'Greek', 'Hebrew', 'Devanagari', 'Thai'];
/** Countries whose own names are in another script than ours. */
const LOCAL_SCRIPT: Record<string, string> = {
  Han: 'CN HK JP MO TW',
  Hangul: 'KP KR',
  Cyrillic: 'BG BY KG KZ ME MK MN RS RU TJ UA',
  Arabic: 'AE AF BH DZ EG IQ IR JO KW LB LY MA MR OM PK PS QA SA SD SY TN YE',
  Greek: 'CY GR',
  Hebrew: 'IL',
  Devanagari: 'IN NP',
  Thai: 'TH',
  Georgian: 'GE',
  Armenian: 'AM',
  Bengali: 'BD',
  Khmer: 'KH',
  Lao: 'LA',
  Myanmar: 'MM',
  Sinhala: 'LK',
  Ethiopic: 'ER ET',
};
const isIn = (script: string) => {
  const letter = new RegExp(`\\p{Script=${script}}`, 'u');
  return (name: string) => letter.test(name);
};
const inScript = SCRIPTS.map(isIn);
const scriptOf = (name: string): number => {
  const found = inScript.findIndex((test) => test(name));
  return found === -1 ? SCRIPTS.length : found;
};
const isLocal = new Map(
  Object.entries(LOCAL_SCRIPT).flatMap(([script, countries]) => {
    const test = isIn(script);
    return countries.split(' ').map((country) => [country, test] as const);
  }),
);

/** At most `MAX_ALIASES` other names, spread over the scripts because the lists are long only for big cities. */
function chooseAliases(name: string, asciiName: string, country: string, listed: string[]): string[] {
  const seen = new Set([plainName(name)]);
  const usable = [asciiName, ...listed.filter((each) => WELL_KNOWN.has(each)), ...listed]
    .map(clean)
    .filter((each) => {
      const plain = plainName(each);
      // Those in small Latin letters are only another script spelled out, sound by sound.
      if (!plain || each.length > 100 || /^[a-z'ʿ]/.test(each) || /https?:|[<>]/.test(each) || seen.has(plain)) return false;
      seen.add(plain);
      return true;
    });
  // Three in the country's own script and five Latin ones, then two from each script a turn.
  const chosen = usable.filter((each) => isLocal.get(country)?.(each)).slice(0, 3);
  const groups = SCRIPTS.concat('other').map((_, script) =>
    usable.filter((each) => scriptOf(each) === script && !chosen.includes(each)),
  );
  chosen.push(...groups[0].splice(0, 5));
  while (chosen.length < MAX_ALIASES && groups.some((group) => group.length > 0)) {
    for (const group of groups) chosen.push(...group.splice(0, 2));
  }
  return chosen.slice(0, MAX_ALIASES);
}

/** On one line, without characters that show nothing. */
const clean = (text: string): string => text.normalize('NFC').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();

function build(folder: string): void {
  const read = (file: string) =>
    readFileSync(path.join(folder, file), 'utf8').split('\n').filter(Boolean).map((line) => line.split('\t'));
  const admins = new Map(read('admin1CodesASCII.txt').map(([code, name]) => [code, clean(name)]));
  const lines = read('cities5000.txt').flatMap((columns) => {
    const [id, rawName, ascii, others, lat, lng, , kind, country, , admin] = columns;
    if (LEFT_OUT.has(kind)) return [];
    if (!COUNTRIES[country]) throw new Error(`Not in lib/data/countries.ts: ${country}`);
    const name = clean(rawName);
    const asciiName = clean(ascii);
    const aliases = chooseAliases(name, asciiName, country, others.split(','));
    const line = [
      id, name, asciiName === name ? '' : asciiName, admins.get(`${country}.${admin}`) ?? '', country, lat, lng, columns[14],
      columns[17], aliases.join(','),
    ].join('\t');
    parseTown(line); // refuses anything odd
    return [{ line, country, id: Number(id) }];
  });
  // Always in the same order, so that a new version shows only what changed.
  lines.sort((a, b) => (a.country < b.country ? -1 : a.country > b.country ? 1 : a.id - b.id));
  const file = gzipSync(lines.map(({ line }) => line).join('\n'), { level: 9 });
  writeFileSync(TOWNS_FILE, file);
  console.log(`${lines.length} towns, ${(file.length / 1024 / 1024).toFixed(1)} MB.`);
}

const folder = process.argv[2];
if (!folder) throw new Error('Usage: npx tsx scripts/buildTowns.ts <folder with the GeoNames files>');
build(folder);

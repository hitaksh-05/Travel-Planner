import { writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Makes `lib/data/priceLevels.ts` from the World Bank's International Comparison
 * Program (CC BY 4.0): `npx tsx scripts/buildPriceLevels.ts`
 */

const API = 'https://api.worldbank.org/v2';
/** Restaurants and hotels, food, and transport services. */
const SERIES = ['1111000', '1101100', '1107300'];

interface Row {
  variable: { concept: string; id: string }[];
  value: number | null;
}

async function read(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.json();
}

/** Of each economy, the latest year that has a value. */
async function levels(series: string): Promise<Map<string, number>> {
  const found = new Map<string, { year: string; value: number }>();
  for (let page = 1, pages = 1; page <= pages; page++) {
    const body = await read(
      `${API}/sources/90/country/all/series/${series}/classification/PX.WL/time/all/data?format=json&per_page=1000&page=${page}`,
    );
    pages = body.pages;
    for (const { variable, value } of body.source.data as Row[]) {
      if (value === null) continue;
      const at = Object.fromEntries(variable.map(({ concept, id }) => [concept, id]));
      if ((found.get(at.Country)?.year ?? '') < at.Time) found.set(at.Country, { year: at.Time, value });
    }
  }
  return new Map([...found].map(([country, { value }]) => [country, Math.round(value * 10) / 10]));
}

async function main() {
  const [, countries] = await read(`${API}/country?format=json&per_page=400`);
  const all = await Promise.all(SERIES.map(levels));
  const lines = (countries as { id: string; iso2Code: string; region: { id: string } }[])
    // Not the sums over regions.
    .filter(({ region }) => region.id !== 'NA')
    .flatMap(({ id, iso2Code }) => {
      const values = all.map((each) => each.get(id));
      return values.every((value) => value !== undefined) ? [`  ${iso2Code}: [${values.join(', ')}],`] : [];
    })
    .sort();
  writeFileSync(
    path.join(process.cwd(), 'lib/data/priceLevels.ts'),
    `/*
 * How dear each country is, World = 100: restaurants and hotels, food, and
 * transport services. From the World Bank, International Comparison Program
 * 2021 (2017 where there is no later value), licence CC BY 4.0.
 * Made by the script \`buildPriceLevels.ts\`; do not edit by hand.
 */
export const PRICE_LEVELS: Record<string, [number, number, number]> = {
${lines.join('\n')}
};
`,
  );
  console.log(`${lines.length} economies`);
}

void main();

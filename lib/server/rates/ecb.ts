import { isDateStr, type DateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';

const SOURCE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const TIMEOUT_MS = 10_000;
/** The bank lists about 30. Far fewer means rows have gone missing. */
const MIN_CURRENCIES = 20;
const ROW = /<Cube\s+currency\s*=\s*(['"])([A-Z]{3})\1\s+rate\s*=\s*(['"])(\d+(?:\.\d+)?)\3\s*\/>/g;

/** The European Central Bank's reference rates of its last working day, as XML. */
export async function downloadEcbRates(): Promise<string> {
  const response = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The rate download answered ${response.status}.`);
  return response.text();
}

/**
 * Reads the file, which gives units per euro, as units per rupee. Throws unless
 * the whole file makes sense. Currencies the app does not have are left out.
 */
export function parseEcbRates(xml: string): { date: DateStr; perInr: Record<string, number> } {
  // The dated block holds the rows. It and two closing tags end the file, so a file cut short does not match.
  const file = /<Cube\s+time\s*=\s*(['"])([^'"]*)\1\s*>([\s\S]*)<\/Cube>\s*<\/Cube>\s*<\/gesmes:Envelope>\s*$/.exec(xml);
  if (!/<gesmes:Envelope\s/.test(xml) || !file) throw new Error('Not a complete rate file.');
  // Rows that are commented out are not rates.
  if (/<!--(?:(?!-->)[\s\S])*<Cube/.test(xml)) throw new Error('The rate file has rows in a comment.');
  const [, , date, block] = file;
  if (!isDateStr(date)) throw new Error('The rate file has no valid date.');

  if (block.replace(ROW, '').trim() !== '') throw new Error('The rate file has an unreadable row.');
  const rows = [...block.matchAll(ROW)];
  const perEuro = new Map(rows.map((match) => [match[2], Number(match[4])]));
  if (perEuro.size !== rows.length) throw new Error('The rate file lists a currency twice.');
  if (perEuro.size < MIN_CURRENCIES) throw new Error('The rate file has too few currencies.');
  const rupees = perEuro.get('INR');
  if (rupees === undefined) throw new Error('The rate file has no rupee rate.');

  const perInr: Record<string, number> = { INR: 1, EUR: 1 / rupees };
  for (const [currency, rate] of perEuro) {
    if (currency !== 'INR' && CURRENCIES.includes(currency)) perInr[currency] = rate / rupees;
  }
  // A number with too many digits reads as infinity or zero, and so can a division.
  const usable = (rate: number) => rate > 0 && Number.isFinite(rate);
  if (![...perEuro.values(), ...Object.values(perInr)].every(usable)) {
    throw new Error('The rate file has an unusable rate.');
  }
  return { date, perInr };
}

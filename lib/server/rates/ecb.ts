import { isDateStr, type DateStr } from '@/lib/domain/dates';
import { CURRENCIES } from '@/lib/domain/money';

const SOURCE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const TIMEOUT_MS = 10_000;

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
  if (!/<gesmes:Envelope\s/.test(xml) || !/<\/gesmes:Envelope>\s*$/.test(xml)) throw new Error('Not a complete rate file.');
  const dates = [...xml.matchAll(/<Cube\s+time=(['"])([^'"]*)\1\s*>/g)].map((match) => match[2]);
  if (dates.length !== 1 || !isDateStr(dates[0])) throw new Error('The rate file has no valid date.');

  const rows = [...xml.matchAll(/<Cube\s+currency=(['"])([A-Z]{3})\1\s+rate=(['"])(\d+(?:\.\d+)?)\3\s*\/>/g)];
  const perEuro = new Map(rows.map((match) => [match[2], Number(match[4])]));
  // Every row must have been readable, and no currency listed twice.
  const rowCount = xml.match(/<Cube\s+currency\b/g)?.length;
  if (rowCount !== perEuro.size || [...perEuro.values()].some((rate) => rate <= 0)) {
    throw new Error('The rate file has an unusable rate.');
  }
  const rupees = perEuro.get('INR');
  if (rupees === undefined) throw new Error('The rate file has no rupee rate.');

  const perInr: Record<string, number> = { INR: 1, EUR: 1 / rupees };
  for (const [currency, rate] of perEuro) {
    if (currency !== 'INR' && CURRENCIES.includes(currency)) perInr[currency] = rate / rupees;
  }
  return { date: dates[0], perInr };
}

import { NextResponse } from 'next/server';
import { COUNTRIES } from '@/lib/countries';

interface RestCountry {
  cca2?: string;
  name?: { common?: string };
  capital?: string[];
  region?: string;
  subregion?: string;
  flags?: { svg?: string; png?: string };
}

export async function GET() {
  try {
    const response = await fetch(
      'https://restcountries.com/v3.1/all?fields=cca2,name,capital,region,subregion,flags',
      { next: { revalidate: 86400 } }
    );

    if (response.ok) {
      const data = (await response.json()) as RestCountry[];
      const countries = data
        .filter((country) => country.cca2 && country.name?.common)
        .map((country) => ({
          cca2: country.cca2,
          name: { common: country.name?.common || '' },
          capital: country.capital || [],
          region: country.region || 'World',
          subregion: country.subregion || country.region || 'World',
          flags: country.flags || {},
        }))
        .sort((a, b) => a.name.common.localeCompare(b.name.common));

      return NextResponse.json({ success: true, countries, source: 'restcountries' });
    }
  } catch (error) {
    console.warn('Country directory upstream unavailable:', error);
  }

  const fallbackCountries = COUNTRIES.map((name, index) => ({
    cca2: `F${String(index).padStart(2, '0')}`,
    name: { common: name },
    capital: [],
    region: 'World',
    subregion: 'World',
    flags: {},
  }));

  return NextResponse.json({ success: true, countries: fallbackCountries, source: 'local-fallback' });
}

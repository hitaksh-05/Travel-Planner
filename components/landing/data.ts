import { CITIES, type CityData } from '@/lib/data/cities';

/** The one place where the landing page gets its cities from. */
export type LandingCity = Pick<
  CityData,
  'key' | 'name' | 'countryName' | 'countryCode' | 'imageUrl' | 'description' | 'dailyCostInr'
>;

const toLanding = ({ key, name, countryName, countryCode, imageUrl, description, dailyCostInr }: CityData): LandingCity => ({
  key,
  name,
  countryName,
  countryCode,
  imageUrl,
  description,
  dailyCostInr,
});

const city = (key: string) => toLanding(CITIES.find((each) => each.key === key)!);

export const HERO_KEYS = ['rome', 'tokyo', 'paris'] as const;
export type HeroKey = (typeof HERO_KEYS)[number];
export const HERO_CITIES = HERO_KEYS.map((key) => city(key) as LandingCity & { key: HeroKey });

export const POPULAR = [...CITIES]
  .sort((a, b) => b.popularity - a.popularity)
  .slice(0, 8)
  .map(toLanding);

/** For choosing where to go. */
export const DESTINATIONS = CITIES.map(({ key, name }) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, 'en'));

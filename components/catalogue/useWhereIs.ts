import { useFormats } from '@/lib/client/useFormats';
import type { City } from '@/lib/domain/types';
import { whereIs } from './options';

/** `whereIs`, with the country named in the page's language. */
export function useWhereIs(): (city: Pick<City, 'name' | 'admin' | 'countryName' | 'countryCode'>) => string {
  const { countryName } = useFormats();
  return (city) => whereIs({ ...city, countryName: countryName(city.countryCode, city.countryName) });
}

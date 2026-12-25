import { cityQuery, listCities } from '@/lib/server/catalogue/service';
import { route } from '@/lib/server/http';

/** Searching all towns is work for the database. The browser asks when typing pauses, so nobody gets near this. */
const limit = { name: 'city-search', max: 120, windowSec: 60 };

export const GET = route({ query: cityQuery, limit }, ({ query }) => listCities(query));

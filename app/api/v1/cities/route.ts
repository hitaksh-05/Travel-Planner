import { citySearch, listCities } from '@/lib/server/catalogue/service';
import { route } from '@/lib/server/http';

export const GET = route({ query: citySearch }, ({ query }) => listCities(query));

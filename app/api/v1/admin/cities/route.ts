import { createCity, listCities } from '@/lib/server/admin/cities';
import { cityListQuery, newCity } from '@/lib/server/admin/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'admin', query: cityListQuery }, ({ query }) => listCities(query));

export const POST = route({ auth: 'admin', body: newCity }, ({ body }) => createCity(body));

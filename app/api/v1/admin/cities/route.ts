import { createCity, listCities } from '@/lib/server/admin/cities';
import { newCity, pageQuery } from '@/lib/server/admin/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'admin', query: pageQuery }, ({ query }) => listCities(query.page));

export const POST = route({ auth: 'admin', body: newCity }, ({ body }) => createCity(body));

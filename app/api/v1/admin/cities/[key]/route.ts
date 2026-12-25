import { deleteCity, updateCity } from '@/lib/server/admin/cities';
import { cityChanges } from '@/lib/server/admin/schemas';
import { route } from '@/lib/server/http';

export const PATCH = route({ auth: 'admin', body: cityChanges }, ({ params, body }) => updateCity(params.key, body));

export const DELETE = route({ auth: 'admin' }, ({ params }) => deleteCity(params.key));

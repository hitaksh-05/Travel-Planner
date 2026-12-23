import { deleteItinerary, updateItinerary } from '@/lib/server/admin/itineraries';
import { itineraryChanges } from '@/lib/server/admin/schemas';
import { route } from '@/lib/server/http';

export const PATCH = route({ auth: 'admin', body: itineraryChanges }, ({ params, body }) => updateItinerary(params.key, body));

export const DELETE = route({ auth: 'admin' }, ({ params }) => deleteItinerary(params.key));

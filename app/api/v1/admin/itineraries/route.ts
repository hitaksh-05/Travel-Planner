import { createItinerary, listItineraries } from '@/lib/server/admin/itineraries';
import { newItinerary, pageQuery } from '@/lib/server/admin/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'admin', query: pageQuery }, ({ query }) => listItineraries(query.page));

export const POST = route({ auth: 'admin', body: newItinerary }, ({ body }) => createItinerary(body));

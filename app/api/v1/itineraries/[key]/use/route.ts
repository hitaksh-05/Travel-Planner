import { route } from '@/lib/server/http';
import { itineraryUse } from '@/lib/server/itineraries/schemas';
import { createFromItinerary } from '@/lib/server/itineraries/service';

export const POST = route({ auth: 'user', body: itineraryUse }, ({ user, params, body }) =>
  createFromItinerary(user, params.key, body),
);

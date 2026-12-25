import { route } from '@/lib/server/http';
import { createFromItinerary } from '@/lib/server/itineraries/service';
import { tripCopy } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: tripCopy }, ({ user, params, body }) =>
  createFromItinerary(user, params.key, body),
);

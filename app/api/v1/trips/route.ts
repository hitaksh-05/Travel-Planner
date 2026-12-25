import { route } from '@/lib/server/http';
import { listTrips } from '@/lib/server/trips/list';
import { newTrip, tripSearch } from '@/lib/server/trips/schemas';
import { createTrip } from '@/lib/server/trips/service';

export const GET = route({ auth: 'user', query: tripSearch }, ({ user, query }) => listTrips(user.id, query));

export const POST = route({ auth: 'user', body: newTrip }, ({ user, body }) => createTrip(user, body));

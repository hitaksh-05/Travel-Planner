import { route } from '@/lib/server/http';
import { tripChanges, tripRemoval } from '@/lib/server/trips/schemas';
import { deleteTrip, getTrip, updateTrip } from '@/lib/server/trips/service';

export const GET = route({ auth: 'user' }, ({ user, params }) => getTrip(user.id, params.id));

export const PATCH = route({ auth: 'user', body: tripChanges }, ({ user, params, body }) =>
  updateTrip(user.id, params.id, body),
);

export const DELETE = route({ auth: 'user', body: tripRemoval }, ({ user, params, body }) =>
  deleteTrip(user.id, params.id, body.version),
);

import { route } from '@/lib/server/http';
import { stopChanges, stopRemoval } from '@/lib/server/trips/schemas';
import { removeStop, updateStop } from '@/lib/server/trips/stops';

export const PATCH = route({ auth: 'user', body: stopChanges }, ({ user, params, body }) =>
  updateStop(user.id, params.id, params.stopId, body),
);

export const DELETE = route({ auth: 'user', body: stopRemoval }, ({ user, params, body }) =>
  removeStop(user.id, params.id, params.stopId, body),
);

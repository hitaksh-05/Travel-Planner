import { route } from '@/lib/server/http';
import { addActivity } from '@/lib/server/trips/activities';
import { newActivity } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: newActivity }, ({ user, params, body }) =>
  addActivity(user.id, params.id, params.stopId, body),
);

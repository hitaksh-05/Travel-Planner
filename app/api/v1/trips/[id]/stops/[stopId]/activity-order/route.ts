import { route } from '@/lib/server/http';
import { orderActivities } from '@/lib/server/trips/activities';
import { activityOrder } from '@/lib/server/trips/schemas';

export const PUT = route({ auth: 'user', body: activityOrder }, ({ user, params, body }) =>
  orderActivities(user.id, params.id, params.stopId, body),
);

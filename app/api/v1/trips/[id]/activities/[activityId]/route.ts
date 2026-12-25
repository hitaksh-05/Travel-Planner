import { route } from '@/lib/server/http';
import { removeActivity, updateActivity } from '@/lib/server/trips/activities';
import { activityChanges, removal } from '@/lib/server/trips/schemas';

export const PATCH = route({ auth: 'user', body: activityChanges }, ({ user, params, body }) =>
  updateActivity(user.id, params.id, params.activityId, body),
);

export const DELETE = route({ auth: 'user', body: removal }, ({ user, params, body }) =>
  removeActivity(user.id, params.id, params.activityId, body.version),
);

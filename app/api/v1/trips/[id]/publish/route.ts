import { route } from '@/lib/server/http';
import { publishTrip } from '@/lib/server/sharing/service';
import { visibilityChange } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: visibilityChange }, ({ user, params, body }) =>
  publishTrip(user, params.id, body.version),
);

import { route } from '@/lib/server/http';
import { unpublishTrip } from '@/lib/server/sharing/service';
import { visibilityChange } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: visibilityChange }, ({ user, params, body }) =>
  unpublishTrip(user.id, params.id, body.version),
);

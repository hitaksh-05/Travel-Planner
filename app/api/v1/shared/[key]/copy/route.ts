import { route } from '@/lib/server/http';
import { copySharedTrip } from '@/lib/server/sharing/service';
import { tripCopy } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: tripCopy }, ({ user, params, body }) =>
  copySharedTrip(user, params.key, body),
);

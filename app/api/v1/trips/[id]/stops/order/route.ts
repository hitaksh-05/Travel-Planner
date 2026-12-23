import { route } from '@/lib/server/http';
import { stopOrder } from '@/lib/server/trips/schemas';
import { orderStops } from '@/lib/server/trips/stops';

export const PUT = route({ auth: 'user', body: stopOrder }, ({ user, params, body }) =>
  orderStops(user.id, params.id, body),
);

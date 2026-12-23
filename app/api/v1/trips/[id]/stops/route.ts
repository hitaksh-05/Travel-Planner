import { route } from '@/lib/server/http';
import { newStop } from '@/lib/server/trips/schemas';
import { addStop } from '@/lib/server/trips/stops';

export const POST = route({ auth: 'user', body: newStop }, ({ user, params, body }) =>
  addStop(user.id, params.id, body),
);

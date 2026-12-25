import { route } from '@/lib/server/http';
import { updateLeg } from '@/lib/server/trips/legs';
import { legChanges } from '@/lib/server/trips/schemas';

export const PUT = route({ auth: 'user', body: legChanges }, ({ user, params, body }) =>
  updateLeg(user.id, params.id, body),
);

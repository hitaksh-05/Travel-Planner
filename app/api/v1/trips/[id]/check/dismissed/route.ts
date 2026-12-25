import { dismissFinding } from '@/lib/server/check/service';
import { route } from '@/lib/server/http';
import { dismissal } from '@/lib/server/trips/schemas';

export const PUT = route({ auth: 'user', body: dismissal }, ({ user, params, body }) =>
  dismissFinding(user.id, params.id, body),
);

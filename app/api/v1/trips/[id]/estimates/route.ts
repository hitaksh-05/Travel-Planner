import { route } from '@/lib/server/http';
import { updateEstimates } from '@/lib/server/trips/expenses';
import { estimateChanges } from '@/lib/server/trips/schemas';

export const PATCH = route({ auth: 'user', body: estimateChanges }, ({ user, params, body }) =>
  updateEstimates(user.id, params.id, body),
);

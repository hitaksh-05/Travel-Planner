import { route } from '@/lib/server/http';
import { newCost } from '@/lib/server/split/schemas';
import { addCost } from '@/lib/server/split/service';

export const POST = route({ auth: 'user', body: newCost }, ({ user, params, body }) => addCost(user.id, params.id, body));

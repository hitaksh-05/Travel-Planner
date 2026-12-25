import { getMyBudget, setMyTarget } from '@/lib/server/group/myBudget';
import { privateTarget } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => getMyBudget(user.id, params.id));

export const PUT = route({ auth: 'user', body: privateTarget }, ({ user, params, body }) =>
  setMyTarget(user.id, params.id, body),
);

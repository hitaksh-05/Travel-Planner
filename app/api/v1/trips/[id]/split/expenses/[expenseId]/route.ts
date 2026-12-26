import { route } from '@/lib/server/http';
import { costChange, costRemoval } from '@/lib/server/split/schemas';
import { changeCost, removeCost } from '@/lib/server/split/service';

export const PATCH = route({ auth: 'user', body: costChange }, ({ user, params, body }) =>
  changeCost(user.id, params.id, params.expenseId, body),
);

export const DELETE = route({ auth: 'user', body: costRemoval }, ({ user, params, body }) =>
  removeCost(user.id, params.id, params.expenseId, body.version),
);

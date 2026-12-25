import { addMyExpense } from '@/lib/server/group/myBudget';
import { newPrivateExpense } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: newPrivateExpense }, ({ user, params, body }) =>
  addMyExpense(user.id, params.id, body),
);

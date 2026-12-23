import { route } from '@/lib/server/http';
import { removeExpense, updateExpense } from '@/lib/server/trips/expenses';
import { expenseChanges, removal } from '@/lib/server/trips/schemas';

export const PATCH = route({ auth: 'user', body: expenseChanges }, ({ user, params, body }) =>
  updateExpense(user.id, params.id, params.expenseId, body),
);

export const DELETE = route({ auth: 'user', body: removal }, ({ user, params, body }) =>
  removeExpense(user.id, params.id, params.expenseId, body.version),
);

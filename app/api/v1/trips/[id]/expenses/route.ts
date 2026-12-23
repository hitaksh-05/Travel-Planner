import { route } from '@/lib/server/http';
import { addExpense } from '@/lib/server/trips/expenses';
import { newExpense } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: newExpense }, ({ user, params, body }) =>
  addExpense(user.id, params.id, body),
);

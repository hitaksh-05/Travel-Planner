import { removeMyExpense } from '@/lib/server/group/myBudget';
import { route } from '@/lib/server/http';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => removeMyExpense(user.id, params.id, params.expenseId));

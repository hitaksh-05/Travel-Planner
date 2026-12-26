import { route } from '@/lib/server/http';
import { newPayment } from '@/lib/server/split/schemas';
import { addPayment } from '@/lib/server/split/service';

export const POST = route({ auth: 'user', body: newPayment }, ({ user, params, body }) =>
  addPayment(user.id, params.id, body),
);

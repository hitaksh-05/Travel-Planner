import { route } from '@/lib/server/http';
import { removePayment } from '@/lib/server/split/service';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => removePayment(user.id, params.id, params.paymentId));

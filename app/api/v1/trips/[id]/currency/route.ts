import { route } from '@/lib/server/http';
import { changeCurrency } from '@/lib/server/trips/currency';
import { currencyChange } from '@/lib/server/trips/schemas';

export const POST = route({ auth: 'user', body: currencyChange }, ({ user, params, body }) =>
  changeCurrency(user.id, params.id, body),
);

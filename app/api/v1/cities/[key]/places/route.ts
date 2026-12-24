import { route } from '@/lib/server/http';
import { openCity } from '@/lib/server/places/service';

// Not a GET, because it can use up some of the day's allowance. Visitors get what is saved from `activities`.
export const POST = route({ auth: 'user', limit: { name: 'places', max: 60, windowSec: 60 } }, ({ params, user, network }) =>
  openCity(params.key, { id: user.id, emailConfirmed: user.emailConfirmed, network }),
);

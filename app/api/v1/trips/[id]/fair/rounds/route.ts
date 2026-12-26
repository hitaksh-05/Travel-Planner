import { suggestPlaces } from '@/lib/server/fair/service';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user' }, ({ user, params, network }) =>
  suggestPlaces(user.id, params.id, { id: user.id, emailConfirmed: user.emailConfirmed, network }),
);

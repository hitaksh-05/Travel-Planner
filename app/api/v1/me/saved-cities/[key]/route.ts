import { route } from '@/lib/server/http';
import { saveCity } from '@/lib/server/profile/service';

export const PUT = route({ auth: 'user' }, ({ user, params }) => saveCity(user.id, params.key, true));

export const DELETE = route({ auth: 'user' }, ({ user, params }) => saveCity(user.id, params.key, false));

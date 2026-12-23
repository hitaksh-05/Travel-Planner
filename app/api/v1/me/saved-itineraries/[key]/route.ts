import { route } from '@/lib/server/http';
import { saveItinerary } from '@/lib/server/profile/service';

export const PUT = route({ auth: 'user' }, ({ user, params }) => saveItinerary(user.id, params.key, true));

export const DELETE = route({ auth: 'user' }, ({ user, params }) => saveItinerary(user.id, params.key, false));

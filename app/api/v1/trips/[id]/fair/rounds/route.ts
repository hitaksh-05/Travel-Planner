import { suggestPlaces } from '@/lib/server/fair/service';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user' }, ({ user, params }) => suggestPlaces(user.id, params.id));

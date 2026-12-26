import { basics } from '@/lib/server/fair/schemas';
import { setBasics } from '@/lib/server/fair/service';
import { route } from '@/lib/server/http';

export const PUT = route({ auth: 'user', body: basics }, ({ user, params, body }) => setBasics(user.id, params.id, body));

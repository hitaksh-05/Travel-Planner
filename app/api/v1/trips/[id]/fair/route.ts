import { getFair } from '@/lib/server/fair/service';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => getFair(user.id, params.id));

import { getTripCheck } from '@/lib/server/check/service';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => getTripCheck(user.id, params.id));

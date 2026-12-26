import { route } from '@/lib/server/http';
import { getSplit } from '@/lib/server/split/service';

export const GET = route({ auth: 'user' }, ({ user, params }) => getSplit(user.id, params.id));

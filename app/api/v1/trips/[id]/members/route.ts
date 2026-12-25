import { getGroup } from '@/lib/server/group/members';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => getGroup(user.id, params.id));

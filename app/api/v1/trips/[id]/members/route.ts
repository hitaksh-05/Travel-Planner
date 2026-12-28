import { addFriend, getGroup } from '@/lib/server/group/members';
import { friendToAdd } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => getGroup(user.id, params.id));

export const POST = route({ auth: 'user', body: friendToAdd }, ({ user, params, body }) =>
  addFriend(user, params.id, body.userId, body.role),
);

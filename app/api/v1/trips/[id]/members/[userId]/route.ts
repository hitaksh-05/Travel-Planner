import { changeRole, removeMember } from '@/lib/server/group/members';
import { roleChange } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const PATCH = route({ auth: 'user', body: roleChange }, ({ user, params, body }) =>
  changeRole(user.id, params.id, params.userId, body.role),
);

export const DELETE = route({ auth: 'user' }, ({ user, params }) => removeMember(user.id, params.id, params.userId));

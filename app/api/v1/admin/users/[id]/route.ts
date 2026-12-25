import { roleChange } from '@/lib/server/admin/schemas';
import { changeRole } from '@/lib/server/admin/users';
import { route } from '@/lib/server/http';

export const PATCH = route({ auth: 'admin', body: roleChange }, ({ user, params, body }) =>
  changeRole(user.id, params.id, body.role),
);

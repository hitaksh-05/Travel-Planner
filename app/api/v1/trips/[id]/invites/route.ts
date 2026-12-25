import { createInvite } from '@/lib/server/group/invites';
import { newInvite } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: newInvite }, ({ user, params, body, network }) =>
  createInvite(user, params.id, body, network),
);

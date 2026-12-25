import { createInvite } from '@/lib/server/group/invites';
import { requestLocale } from '@/lib/domain/locale';
import { newInvite } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: newInvite }, ({ user, params, body, network, headers }) =>
  createInvite(user, params.id, body, network, requestLocale(headers)),
);

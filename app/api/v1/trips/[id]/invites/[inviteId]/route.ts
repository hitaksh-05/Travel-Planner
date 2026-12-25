import { withdrawInvite } from '@/lib/server/group/invites';
import { route } from '@/lib/server/http';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => withdrawInvite(user.id, params.id, params.inviteId));

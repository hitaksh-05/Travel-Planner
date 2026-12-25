import { joinTrip } from '@/lib/server/group/invites';
import { inviteToken } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: inviteToken }, ({ user, body }) => joinTrip(user, body.token));

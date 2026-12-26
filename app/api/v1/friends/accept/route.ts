import { acceptFriendLink } from '@/lib/server/friends/service';
import { inviteToken } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: inviteToken }, ({ user, body }) => acceptFriendLink(user, body.token));

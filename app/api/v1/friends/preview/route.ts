import { previewFriendLink } from '@/lib/server/friends/service';
import { inviteToken } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

// A POST, so that the token is in no address that could be logged.
export const POST = route({ auth: 'user', body: inviteToken }, ({ user, body }) => previewFriendLink(user.id, body.token));

import { withdrawFriendLink } from '@/lib/server/friends/service';
import { route } from '@/lib/server/http';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => withdrawFriendLink(user.id, params.linkId));

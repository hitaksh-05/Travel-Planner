import { createFriendLink } from '@/lib/server/friends/service';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user' }, ({ user }) => createFriendLink(user));

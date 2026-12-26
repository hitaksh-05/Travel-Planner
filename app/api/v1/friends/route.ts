import { getFriends } from '@/lib/server/friends/service';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user }) => getFriends(user.id));

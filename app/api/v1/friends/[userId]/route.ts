import { removeFriend } from '@/lib/server/friends/service';
import { route } from '@/lib/server/http';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => removeFriend(user.id, params.userId));

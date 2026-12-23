import { route } from '@/lib/server/http';
import { getMe, profileChanges, updateProfile } from '@/lib/server/profile/service';

export const GET = route({ auth: 'user' }, ({ user }) => getMe(user.id));

export const PATCH = route({ auth: 'user', body: profileChanges }, ({ user, body }) => updateProfile(user.id, body));
